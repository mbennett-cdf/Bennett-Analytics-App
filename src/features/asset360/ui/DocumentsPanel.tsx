import { Badge, Shimmer } from '@cognite/aura/components';
import { IconEye, IconFile } from '@tabler/icons-react';

import { ErrorState } from '../../../ui/ErrorState';
import type { CdmFile, NodeRef } from '../services/types';

interface DocumentsPanelProps {
  files: CdmFile[];
  isLoading: boolean;
  error: string | null;
  onPreview: (ref: NodeRef) => void;
}

function mimeLabel(mimeType: string | null): string {
  if (!mimeType) return 'File';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return 'Image';
  if (
    mimeType.includes('word') ||
    mimeType.includes('spreadsheet') ||
    mimeType.includes('presentation')
  )
    return 'Office';
  if (mimeType === 'text/plain' || mimeType === 'text/csv') return 'Text';
  return 'File';
}

function TableSkeleton() {
  return (
    <div className="divide-y divide-border">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3">
          <Shimmer className="h-4 w-2/5">Loading</Shimmer>
          <Shimmer className="h-4 w-1/6">Loading</Shimmer>
          <Shimmer className="h-5 w-12">Loading</Shimmer>
          <Shimmer className="h-4 w-1/6">Loading</Shimmer>
          <Shimmer className="h-7 w-7">Loading</Shimmer>
        </div>
      ))}
    </div>
  );
}

export function DocumentsPanel({ files, isLoading, error, onPreview }: DocumentsPanelProps) {
  if (isLoading) return <TableSkeleton />;

  if (error) {
    return <ErrorState error={error} className="mx-4 my-3" />;
  }

  if (files.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-muted-foreground">
        <IconFile className="size-8 opacity-40" aria-hidden />
        <p className="text-sm">No documents found for this asset</p>
        <p className="max-w-md text-xs text-muted-foreground">
          Documents must be <code className="text-foreground">CogniteFile</code> instances with an{' '}
          <code className="text-foreground">assets</code> relation pointing at this asset (same space
          and external ID). Link files to the asset, not to individual time series.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto" aria-label="Document list">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Name</th>
            <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Category</th>
            <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
            <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground whitespace-nowrap">Uploaded</th>
            <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {files.map((file) => (
            <tr
              key={`${file.space}/${file.externalId}`}
              className="border-b border-border transition-colors last:border-0 hover:bg-accent-background"
            >
              <td className="max-w-[200px] px-4 py-3 font-medium">
                <span className="line-clamp-2">{file.name}</span>
              </td>
              <td className="px-4 py-3 text-muted-foreground">
                {file.category ? (
                  <Badge variant="secondary">{file.category}</Badge>
                ) : (
                  <span>—</span>
                )}
              </td>
              <td className="px-4 py-3">
                <Badge variant="secondary">{mimeLabel(file.mimeType)}</Badge>
              </td>
              <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                {file.uploadedTime
                  ? new Date(file.uploadedTime).toLocaleDateString()
                  : '—'}
              </td>
              <td className="px-4 py-3">
                <button
                  type="button"
                  aria-label="Preview file"
                  title={file.isUploaded ? 'Preview file' : 'File not yet uploaded to CDF'}
                  disabled={!file.isUploaded}
                  onClick={() => onPreview({ space: file.space, externalId: file.externalId })}
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent-background hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <IconEye className="size-4" aria-hidden />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
