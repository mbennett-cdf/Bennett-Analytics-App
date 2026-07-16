import type { FileInfo } from '@cognite/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FileResolutionClient } from './fileResolution';
import {
  clearAllFileCache,
  clearFileCache,
  resolveFileDownloadConfig,
} from './fileResolution';

function makeClient(overrides: Partial<FileResolutionClient> = {}): FileResolutionClient {
  return {
    project: 'publicdatacdm',
    post: vi.fn<FileResolutionClient['post']>(),
    documents: {
      preview: {
        pdfTemporaryLink: vi.fn<
          FileResolutionClient['documents']['preview']['pdfTemporaryLink']
        >(),
      },
    },
    ...overrides,
  };
}

function makeFile(partial: Partial<FileInfo> & Pick<FileInfo, 'id'>): FileInfo {
  return {
    name: 'file.bin',
    mimeType: 'application/octet-stream',
    ...partial,
  } as FileInfo;
}

describe('fileResolution', () => {
  beforeEach(() => {
    clearAllFileCache();
    vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });
  });

  afterEach(() => {
    vi.useRealTimers();
    clearAllFileCache();
  });

  it('resolves natively supported files via extended download link', async () => {
    const client = makeClient({
      post: vi.fn().mockResolvedValue({
        data: { items: [{ downloadUrl: 'https://cdn.example/file.pdf' }] },
      }),
    });
    const file = makeFile({ id: 1, name: 'a.pdf', mimeType: 'application/pdf' });

    const resolved = await resolveFileDownloadConfig(client, file);

    expect(resolved).toEqual({
      url: 'https://cdn.example/file.pdf',
      mimeType: 'application/pdf',
    });
    expect(client.post).toHaveBeenCalledWith(
      '/api/v1/projects/publicdatacdm/files/downloadlink',
      expect.objectContaining({
        data: { items: [{ id: 1 }] },
        params: { extendedExpiration: true },
      })
    );
  });

  it('returns cached config on subsequent calls', async () => {
    const client = makeClient({
      post: vi.fn().mockResolvedValue({
        data: { items: [{ downloadUrl: 'https://cdn.example/file.png' }] },
      }),
    });
    const file = makeFile({ id: 2, name: 'a.png', mimeType: 'image/png' });

    await resolveFileDownloadConfig(client, file);
    await resolveFileDownloadConfig(client, file);

    expect(client.post).toHaveBeenCalledTimes(1);
  });

  it('re-fetches after cache expiry', async () => {
    const client = makeClient({
      post: vi.fn().mockResolvedValue({
        data: { items: [{ downloadUrl: 'https://cdn.example/file.png' }] },
      }),
    });
    const file = makeFile({ id: 3, name: 'a.png', mimeType: 'image/png' });

    await resolveFileDownloadConfig(client, file);
    vi.advanceTimersByTime(59 * 60 * 1000 + 1);
    await resolveFileDownloadConfig(client, file);

    expect(client.post).toHaveBeenCalledTimes(2);
  });

  it('uses document preview API for Office files', async () => {
    const client = makeClient({
      documents: {
        preview: {
          pdfTemporaryLink: vi.fn().mockResolvedValue({ temporaryLink: 'https://cdn.example/tmp.pdf' }),
        },
      },
    });
    const file = makeFile({
      id: 4,
      name: 'spec.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    const resolved = await resolveFileDownloadConfig(client, file);

    expect(resolved).toEqual({
      url: 'https://cdn.example/tmp.pdf',
      mimeType: 'application/pdf',
    });
    expect(client.documents.preview.pdfTemporaryLink).toHaveBeenCalledWith(4);
  });

  it('throws for unsupported types', async () => {
    const client = makeClient();
    const file = makeFile({ id: 5, name: 'model.glb', mimeType: 'model/gltf-binary' });

    await expect(resolveFileDownloadConfig(client, file)).rejects.toThrow(/Unsupported file type/);
  });

  it('throws when download link response is empty', async () => {
    const client = makeClient({
      post: vi.fn().mockResolvedValue({ data: { items: [{}] } }),
    });
    const file = makeFile({ id: 6, name: 'a.pdf', mimeType: 'application/pdf' });

    await expect(resolveFileDownloadConfig(client, file)).rejects.toThrow(/No download URL/);
  });

  it('clearFileCache removes a project-scoped entry', async () => {
    const client = makeClient({
      post: vi.fn().mockResolvedValue({
        data: { items: [{ downloadUrl: 'https://cdn.example/file.pdf' }] },
      }),
    });
    const file = makeFile({ id: 7, name: 'a.pdf', mimeType: 'application/pdf' });

    await resolveFileDownloadConfig(client, file);
    clearFileCache(7, 'publicdatacdm');
    await resolveFileDownloadConfig(client, file);

    expect(client.post).toHaveBeenCalledTimes(2);
  });
});
