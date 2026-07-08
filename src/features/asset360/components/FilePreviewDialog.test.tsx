import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';

import type { CdmFile } from '../services/types';

import { FilePreviewDialog } from './FilePreviewDialog';

vi.mock('../../../cognite-file-viewer', () => ({
  CogniteFileViewer: () => <div data-testid="file-viewer" />,
}));

vi.mock('@cognite/app-sdk/react', () => ({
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
});
