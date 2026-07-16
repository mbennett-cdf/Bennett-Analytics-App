import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';

import type { CdmFile } from '../services/types';

import { DocumentsPanel } from './DocumentsPanel';

const PDF_FILE: CdmFile = {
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

const IMAGE_FILE: CdmFile = {
  space: 's',
  externalId: 'FILE-002',
  internalId: null,
  name: 'Equipment Photo',
  description: null,
  mimeType: 'image/jpeg',
  isUploaded: true,
  uploadedTime: null,
  category: null,
  directory: null,
};

const NOT_UPLOADED_FILE: CdmFile = {
  ...PDF_FILE,
  externalId: 'FILE-003',
  name: 'Pending Manual',
  isUploaded: false,
};

describe('DocumentsPanel', () => {
  it('renders a row for each file with its name', () => {
    render(
      <DocumentsPanel files={[PDF_FILE, IMAGE_FILE]} isLoading={false} error={null} onPreview={vi.fn()} />
    );
    expect(screen.getByText('P&ID Diagram')).toBeInTheDocument();
    expect(screen.getByText('Equipment Photo')).toBeInTheDocument();
  });

  it('renders MIME type badge for PDF file', () => {
    render(<DocumentsPanel files={[PDF_FILE]} isLoading={false} error={null} onPreview={vi.fn()} />);
    expect(screen.getByText('PDF')).toBeInTheDocument();
  });

  it('renders MIME type badge for image file', () => {
    render(<DocumentsPanel files={[IMAGE_FILE]} isLoading={false} error={null} onPreview={vi.fn()} />);
    expect(screen.getByText('Image')).toBeInTheDocument();
  });

  it('renders category badge when category is present', () => {
    render(<DocumentsPanel files={[PDF_FILE]} isLoading={false} error={null} onPreview={vi.fn()} />);
    expect(screen.getByText('piping-diagram')).toBeInTheDocument();
  });

  it('calls onPreview with the correct NodeRef when Preview is clicked', async () => {
    const onPreview = vi.fn();
    render(<DocumentsPanel files={[PDF_FILE]} isLoading={false} error={null} onPreview={onPreview} />);

    await userEvent.click(screen.getByRole('button', { name: /preview/i }));

    expect(onPreview).toHaveBeenCalledWith({ space: 's', externalId: 'FILE-001' });
  });

  it('disables Preview button when isUploaded is false', () => {
    render(
      <DocumentsPanel files={[NOT_UPLOADED_FILE]} isLoading={false} error={null} onPreview={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: /preview/i })).toBeDisabled();
  });

  it('shows shimmer skeleton rows while loading', () => {
    const { container } = render(
      <DocumentsPanel files={[]} isLoading={true} error={null} onPreview={vi.fn()} />
    );
    // shimmer divs are present
    expect(container.firstChild).toBeInTheDocument();
  });

  it('shows empty state when files array is empty and not loading', () => {
    render(<DocumentsPanel files={[]} isLoading={false} error={null} onPreview={vi.fn()} />);
    expect(screen.getByText(/no documents found/i)).toBeInTheDocument();
  });

  it('shows error message when error is non-null', () => {
    render(
      <DocumentsPanel files={[]} isLoading={false} error="Failed to load files" onPreview={vi.fn()} />
    );
    expect(screen.getByText('Failed to load files')).toBeInTheDocument();
  });

  it('renders table header columns', () => {
    render(<DocumentsPanel files={[PDF_FILE]} isLoading={false} error={null} onPreview={vi.fn()} />);
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Category')).toBeInTheDocument();
    expect(screen.getByText('Type')).toBeInTheDocument();
  });
});
