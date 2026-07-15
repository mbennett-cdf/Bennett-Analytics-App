import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { CdmFile } from '../services/types';

import { FilePreviewDialog } from './FilePreviewDialog';

vi.mock('../../../cognite-file-viewer', () => ({
  // vi.mock required: CogniteFileViewer pulls react-pdf/pdf.js; dialog tests assert chrome + callbacks.
  CogniteFileViewer: ({
    onDocumentLoad,
  }: {
    onDocumentLoad?: (info: { numPages: number }) => void;
  }) => {
    onDocumentLoad?.({ numPages: 3 });
    return <div data-testid="file-viewer" />;
  },
}));

vi.mock('@cognite/app-sdk/react', () => ({
  // vi.mock required: dialog is mounted outside CogniteSdkProvider in unit tests.
  useCogniteSdk: () => ({}),
}));

const FILE: CdmFile = {
  space: 's',
  externalId: 'FILE-001',
  internalId: null,
  name: 'P&ID Diagram',
  description: null,
  mimeType: 'application/pdf',
  isUploaded: true,
  uploadedTime: '2026-05-01T10:00:00Z',
  category: 'piping-diagram',
  directory: '/engineering',
};

describe('FilePreviewDialog', () => {
  it('is not visible when file is null', () => {
    render(<FilePreviewDialog file={null} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders with the file name in the dialog title when file is provided', () => {
    render(<FilePreviewDialog file={FILE} onClose={vi.fn()} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('P&ID Diagram')).toBeInTheDocument();
  });

  it('calls onClose when the close button is clicked', async () => {
    const onClose = vi.fn();
    render(<FilePreviewDialog file={FILE} onClose={onClose} />);

    await userEvent.click(screen.getByRole('button', { name: /close/i }));

    expect(onClose).toHaveBeenCalled();
  });

  it('renders the file viewer when file is provided', () => {
    render(<FilePreviewDialog file={FILE} onClose={vi.fn()} />);
    expect(screen.getByTestId('file-viewer')).toBeInTheDocument();
  });

  it('shows page controls after document load and advances pages', async () => {
    render(<FilePreviewDialog file={FILE} onClose={vi.fn()} />);
    expect(screen.getByText('1 / 3')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('2 / 3')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });

  it('shows cannot preview when file has no identifiers', () => {
    const orphan: CdmFile = {
      ...FILE,
      space: '',
      externalId: '',
      internalId: null,
    };
    render(<FilePreviewDialog file={orphan} onClose={vi.fn()} />);
    expect(screen.getByText('Cannot preview this file.')).toBeInTheDocument();
  });

  it('uses internalId source when space/externalId are missing', () => {
    const byId: CdmFile = { ...FILE, space: '', externalId: '', internalId: 99 };
    render(<FilePreviewDialog file={byId} onClose={vi.fn()} />);
    expect(screen.getByTestId('file-viewer')).toBeInTheDocument();
  });
});
