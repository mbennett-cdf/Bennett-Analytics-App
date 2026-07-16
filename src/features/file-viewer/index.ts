// Component
export { CogniteFileViewer } from './ui/CogniteFileViewer';

// Annotation overlay (for custom compositions)
export {
  DocumentAnnotationOverlay,
  getAnnotationColor,
  getAllAnnotationColors,
} from './ui/DocumentAnnotationOverlay';
export type { DocumentAnnotationOverlayProps } from './ui/DocumentAnnotationOverlay';

// Hooks (for advanced / custom usage)
export { useFileResolver } from './hooks/useFileResolver';
export { useDocumentAnnotations, clearAnnotationCache } from './hooks/useDocumentAnnotations';

// File resolution utilities
export { resolveFileDownloadConfig, clearFileCache, clearAllFileCache } from './fileResolution';

// MIME type utilities
export {
  getViewerType,
  getComputedMimeType,
  inferMimeTypeFromUrl,
  isNativelySupportedMimeType,
  doesDocumentPreviewApiSupportFile,
} from './mimeTypes';

// Types
export type {
  FileSource,
  FileViewerType,
  DocumentAnnotation,
  AnnotationResourceType,
  BoundingRect,
  OverlayRenderInfo,
  ResolvedFile,
  UseFileResolverResult,
  UseDocumentAnnotationsResult,
  CogniteFileViewerProps,
} from './types';
