import { render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeFetchResponse } from '../../../test/fetch';
import type { UseDocumentAnnotationsResult } from '../types';

import { CogniteFileViewer, FileViewerContext } from './CogniteFileViewer';

// react-pdf uses pdfjs-dist with a web-worker URL (import.meta.url) and
// browser-specific rendering APIs (canvas, fonts) that are unavailable in
// jsdom. Stubbing with vi.mock is the only practical option short of shipping
// a full headless-chrome environment.
vi.mock('react-pdf', () => ({
  pdfjs: { GlobalWorkerOptions: { workerSrc: '' } },
  Document: ({
    children,
    loading,
    onLoadSuccess,
  }: {
    children: React.ReactNode;
    loading?: React.ReactNode;
    onLoadSuccess?: (info: { numPages: number }) => void;
  }) => {
    onLoadSuccess?.({ numPages: 2 });
    return (
      <div data-testid="pdf-document">
        {loading}
        {children}
      </div>
    );
  },
  Page: ({ pageNumber }: { pageNumber: number }) => <div data-testid={`pdf-page-${pageNumber}`} />,
}));

const EMPTY_ANNOTATIONS: UseDocumentAnnotationsResult = { annotations: [], isLoading: false, error: null };

function withStubAnnotations(children: ReactNode) {
  return (
    <FileViewerContext.Provider value={{ useAnnotations: () => EMPTY_ANNOTATIONS }}>
      {children}
    </FileViewerContext.Provider>
  );
}

describe('CogniteFileViewer', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn();
    URL.createObjectURL = vi.fn(() => 'blob:mock');
    URL.revokeObjectURL = vi.fn();
  });

  it('shows loading then text content for text urls', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(
      makeFetchResponse({
        ok: true,
        text: async () => 'hello world',
      })
    );

    render(
      withStubAnnotations(
        <CogniteFileViewer source={{ type: 'url', url: 'https://cdn.example/a.txt', mimeType: 'text/plain' }} />
      )
    );

    await waitFor(() => expect(screen.getByText('hello world')).toBeInTheDocument());
  });

  it('shows default error when text fetch fails', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(
      makeFetchResponse({
        ok: false,
        status: 500,
      })
    );

    render(
      withStubAnnotations(
        <CogniteFileViewer source={{ type: 'url', url: 'https://cdn.example/a.txt', mimeType: 'text/plain' }} />
      )
    );

    await waitFor(() =>
      expect(screen.getByText(/Failed to load file: HTTP 500/)).toBeInTheDocument()
    );
  });

  it('shows unsupported message for unknown mime types', async () => {
    render(
      withStubAnnotations(
        <CogniteFileViewer
          source={{ type: 'url', url: 'https://cdn.example/a.bin', mimeType: 'application/octet-stream' }}
        />
      )
    );

    await waitFor(() =>
      expect(screen.getByText(/Unsupported file type: application\/octet-stream/)).toBeInTheDocument()
    );
  });

  it('uses custom unsupported renderer', async () => {
    render(
      withStubAnnotations(
        <CogniteFileViewer
          source={{ type: 'url', url: 'https://cdn.example/a.bin', mimeType: 'application/octet-stream' }}
          renderUnsupported={(mime) => <div>Nope:{mime}</div>}
        />
      )
    );

    await waitFor(() => expect(screen.getByText('Nope:application/octet-stream')).toBeInTheDocument());
  });

  it('renders pdf document for pdf urls', async () => {
    render(
      withStubAnnotations(
        <CogniteFileViewer source={{ type: 'url', url: 'https://cdn.example/a.pdf', mimeType: 'application/pdf' }} />
      )
    );

    await waitFor(() => expect(screen.getByTestId('pdf-document')).toBeInTheDocument());
    expect(screen.getByTestId('pdf-page-1')).toBeInTheDocument();
  });

  it('renders image after blob fetch and load', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(
      makeFetchResponse({
        ok: true,
        blob: async () => new Blob(['img'], { type: 'image/png' }),
      })
    );

    render(
      withStubAnnotations(
        <CogniteFileViewer source={{ type: 'url', url: 'https://cdn.example/a.png', mimeType: 'image/png' }} />
      )
    );

    await waitFor(() => expect(document.querySelector('img')).toBeTruthy());
    const img = document.querySelector('img') as HTMLImageElement;
    Object.defineProperty(img, 'naturalWidth', { value: 200 });
    Object.defineProperty(img, 'naturalHeight', { value: 100 });
    img.dispatchEvent(new Event('load'));

    await waitFor(() => expect(document.querySelectorAll('img').length).toBeGreaterThan(0));
  });

  it('shows resolver error when client is missing for cdf source', async () => {
    render(
      withStubAnnotations(
        <CogniteFileViewer source={{ type: 'internalId', id: 1 }} />
      )
    );

    await waitFor(() =>
      expect(screen.getByText(/CogniteClient is required/)).toBeInTheDocument()
    );
  });

  it('supports custom loading and error renderers on the shell', async () => {
    const props: ComponentProps<typeof CogniteFileViewer> = {
      source: { type: 'internalId', id: 1 },
      renderLoading: () => <div>Custom loading</div>,
      renderError: (e) => <div>Custom:{e.message}</div>,
    };
    const { rerender } = render(withStubAnnotations(<CogniteFileViewer {...props} />));
    // loading may flash; wait for error path
    await waitFor(() => expect(screen.getByText(/Custom:/)).toBeInTheDocument());
    rerender(withStubAnnotations(<CogniteFileViewer {...props} />));
  });
});
