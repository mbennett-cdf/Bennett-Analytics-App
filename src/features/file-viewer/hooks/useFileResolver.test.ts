import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as fileResolution from '../fileResolution';

import type { FileResolverClient } from './useFileResolver';
import { useFileResolver } from './useFileResolver';

function makeFileResolverClient(overrides: Partial<FileResolverClient> = {}): FileResolverClient {
  return {
    project: 'publicdatacdm',
    post: vi.fn<FileResolverClient['post']>(),
    documents: {
      preview: {
        pdfTemporaryLink: vi.fn<FileResolverClient['documents']['preview']['pdfTemporaryLink']>(),
      },
    },
    files: { retrieve: vi.fn<FileResolverClient['files']['retrieve']>() },
    ...overrides,
  };
}

describe('useFileResolver', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves url sources without a client', async () => {
    const { result } = renderHook(() =>
      useFileResolver({ type: 'url', url: 'https://cdn.example/doc.pdf', mimeType: 'application/pdf' })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.url).toBe('https://cdn.example/doc.pdf');
    expect(result.current.mimeType).toBe('application/pdf');
    expect(result.current.error).toBeNull();
  });

  it('infers mime type from url when omitted', async () => {
    const { result } = renderHook(() =>
      useFileResolver({ type: 'url', url: 'https://cdn.example/notes.txt' })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.mimeType).toBe('text/plain');
  });

  it('errors when CDF sources lack a client', async () => {
    const { result } = renderHook(() =>
      useFileResolver({ type: 'internalId', id: 42 })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error?.message).toMatch(/CogniteClient is required/);
  });

  it('resolves internalId via files.retrieve + download config', async () => {
    // vi.spyOn patches the exported function so the hook uses the stub without
    // needing to inject resolveFileDownloadConfig as a separate dep.
    const resolveSpy = vi.spyOn(fileResolution, 'resolveFileDownloadConfig').mockResolvedValue({
      url: 'https://cdn.example/out.pdf',
      mimeType: 'application/pdf',
    });
    const client = makeFileResolverClient({
      files: {
        retrieve: vi.fn().mockResolvedValue([
          {
            id: 42,
            name: 'out.pdf',
            mimeType: 'application/pdf',
            uploaded: true,
            instanceId: { space: 's', externalId: 'FILE-1' },
          },
        ]),
      },
    });

    const { result } = renderHook(() => useFileResolver({ type: 'internalId', id: 42 }, client));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(client.files.retrieve).toHaveBeenCalledWith([{ id: 42 }]);
    expect(resolveSpy).toHaveBeenCalled();
    expect(result.current.url).toBe('https://cdn.example/out.pdf');
    expect(result.current.instanceId).toEqual({ space: 's', externalId: 'FILE-1' });
  });

  it('falls back to source instanceId when API omits it', async () => {
    vi.spyOn(fileResolution, 'resolveFileDownloadConfig').mockResolvedValue({
      url: 'https://cdn.example/out.pdf',
      mimeType: 'application/pdf',
    });
    const client = makeFileResolverClient({
      files: {
        retrieve: vi.fn().mockResolvedValue([{ id: 9, name: 'out.pdf', mimeType: 'application/pdf', uploaded: true }]),
      },
    });

    const { result } = renderHook(() =>
      useFileResolver({ type: 'instanceId', space: 's', externalId: 'FILE-9' }, client)
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(client.files.retrieve).toHaveBeenCalledWith([
      { instanceId: { space: 's', externalId: 'FILE-9' } },
    ]);
    expect(result.current.instanceId).toEqual({ space: 's', externalId: 'FILE-9' });
  });

  it('surfaces retrieve failures', async () => {
    const client = makeFileResolverClient({
      files: {
        retrieve: vi.fn().mockRejectedValue(new Error('boom')),
      },
    });

    const { result } = renderHook(() => useFileResolver({ type: 'internalId', id: 1 }, client));

    await waitFor(() => expect(result.current.error?.message).toBe('boom'));
  });

  it('errors when retrieve returns no file', async () => {
    const client = makeFileResolverClient({
      files: { retrieve: vi.fn().mockResolvedValue([]) },
    });

    const { result } = renderHook(() =>
      useFileResolver({ type: 'instanceId', space: 's', externalId: 'MISSING' }, client),
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error?.message).toMatch(/No file content found/);
  });

  it('errors when file metadata exists but content is not uploaded', async () => {
    const client = makeFileResolverClient({
      files: {
        retrieve: vi.fn().mockResolvedValue([
          { id: 3, name: 'draft.pdf', mimeType: 'application/pdf', uploaded: false },
        ]),
      },
    });

    const { result } = renderHook(() => useFileResolver({ type: 'internalId', id: 3 }, client));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error?.message).toMatch(/not been uploaded/);
  });

  it('uses mime type hints from the source when retrieve omits them', async () => {
    const resolveSpy = vi.spyOn(fileResolution, 'resolveFileDownloadConfig').mockResolvedValue({
      url: 'https://cdn.example/out.pdf',
      mimeType: 'application/pdf',
    });
    const client = makeFileResolverClient({
      files: {
        retrieve: vi.fn().mockResolvedValue([{ id: 9, name: 'out.pdf', uploaded: true }]),
      },
    });

    const { result } = renderHook(() =>
      useFileResolver(
        { type: 'instanceId', space: 's', externalId: 'FILE-9', mimeType: 'application/pdf' },
        client,
      ),
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(resolveSpy).toHaveBeenCalledWith(
      client,
      expect.objectContaining({ mimeType: 'application/pdf' }),
    );
    expect(result.current.url).toBe('https://cdn.example/out.pdf');
  });

  it('ignores stale responses when source changes', async () => {
    let resolveFirst!: (value: unknown) => void;
    const first = new Promise((resolve) => {
      resolveFirst = resolve;
    });
    const client = makeFileResolverClient({
      files: {
        retrieve: vi
          .fn()
          .mockImplementationOnce(() => first)
          .mockResolvedValueOnce([
            { id: 2, name: 'b.pdf', mimeType: 'application/pdf', uploaded: true, instanceId: { space: 's', externalId: 'B' } },
          ]),
      },
    });
    vi.spyOn(fileResolution, 'resolveFileDownloadConfig').mockResolvedValue({
      url: 'https://cdn.example/b.pdf',
      mimeType: 'application/pdf',
    });

    const { result, rerender } = renderHook(
      ({ id }) => useFileResolver({ type: 'internalId', id }, client),
      { initialProps: { id: 1 } }
    );

    rerender({ id: 2 });
    await waitFor(() => expect(result.current.url).toBe('https://cdn.example/b.pdf'));

    await act(async () => {
      resolveFirst([
        { id: 1, name: 'a.pdf', mimeType: 'application/pdf', uploaded: true, instanceId: { space: 's', externalId: 'A' } },
      ]);
    });

    expect(result.current.instanceId).toEqual({ space: 's', externalId: 'B' });
  });
});
