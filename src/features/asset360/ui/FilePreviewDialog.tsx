import { useCogniteSdk } from '@cognite/app-sdk/react';
import {
  Badge,
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Separator,
} from '@cognite/aura/components';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { useState } from 'react';

import { CogniteFileViewer } from '../../file-viewer';
import type { FileSource } from '../../file-viewer/types';
import type { CdmFile } from '../services/types';

interface FilePreviewDialogProps {
  file: CdmFile | null;
  onClose: () => void;
}

function resolveSource(file: CdmFile): FileSource | null {
  if (file.space && file.externalId) {
    return {
      type: 'instanceId',
      space: file.space,
      externalId: file.externalId,
      name: file.name,
      mimeType: file.mimeType,
    };
  }
  if (file.internalId !== null) {
    return { type: 'internalId', id: file.internalId };
  }
  return null;
}

interface ViewerProps {
  file: CdmFile;
  onClose: () => void;
}

function ViewerContent({ file, onClose }: ViewerProps) {
  const sdk = useCogniteSdk();
  const [page, setPage] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const source = resolveSource(file);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="flex max-w-5xl flex-col"
        style={{ height: '90vh', gap: 0, padding: 0 }}
      >
        <DialogHeader style={{ flexShrink: 0, padding: '1rem 1.5rem' }}>
          <div className="flex items-center justify-between gap-4">
            <DialogTitle className="truncate">{file.name}</DialogTitle>
            <DialogClose onClick={onClose} />
          </div>
          {numPages > 0 && (
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded border border-border text-muted-foreground transition-colors hover:bg-accent-background disabled:cursor-not-allowed disabled:opacity-40"
              >
                <IconChevronLeft className="size-4" aria-hidden />
              </button>
              <Badge variant="secondary">
                {page} / {numPages}
              </Badge>
              <button
                type="button"
                aria-label="Next page"
                disabled={page >= numPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded border border-border text-muted-foreground transition-colors hover:bg-accent-background disabled:cursor-not-allowed disabled:opacity-40"
              >
                <IconChevronRight className="size-4" aria-hidden />
              </button>
            </div>
          )}
        </DialogHeader>
        <Separator />
        <div className="min-h-0 flex-1 overflow-hidden">
          {source ? (
            <CogniteFileViewer
              source={source}
              client={sdk}
              page={page}
              onPageChange={setPage}
              onDocumentLoad={({ numPages: n }) => setNumPages(n)}
              zoom={zoom}
              onZoomChange={setZoom}
              showAnnotations
              style={{ width: '100%', height: '100%' }}
              renderLoading={() => (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  Loading…
                </div>
              )}
              renderError={(e) => (
                <p className="p-4 text-sm text-destructive-foreground">{e.message}</p>
              )}
            />
          ) : (
            <p className="p-4 text-sm text-muted-foreground">Cannot preview this file.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function FilePreviewDialog({ file, onClose }: FilePreviewDialogProps) {
  if (!file) return null;
  return (
    <ViewerContent
      key={`${file.space}/${file.externalId}`}
      file={file}
      onClose={onClose}
    />
  );
}
