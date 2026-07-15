## File inventory: Bennett Analytics App

| File | Structure | Quality | Patterns | Tests | Notes |
| ---- | --------- | ------- | -------- | ----- | ----- |
| `src/App.tsx` | 5 | 4 | 4 | ✓ | Apps API auth and host-state wiring are clean; host connection rejection is not handled. |
| `src/App.test.tsx` | 5 | 5 | 4 | N/A | Covers host connection and SDK provider fallbacks. |
| `src/main.tsx` | 5 | 5 | N/A | N/A | Stable application bootstrap and shared QueryClient. |
| `src/hooks/useDebouncedValue.ts` | 5 | 5 | 5 | ✓ | Timer cleanup and 300 ms debounce are tested. |
| `src/hooks/useDebouncedValue.test.ts` | 5 | 5 | 5 | N/A | Focused hook behavior coverage. |
| `src/host/HostApiContext.tsx` | 5 | 5 | 5 | ✓ | Narrow host API context. |
| `src/host/HostApiContext.test.tsx` | 5 | 4 | 3 | N/A | Covers context behavior; test uses an unsafe SDK double cast. |
| `src/features/asset360/useAsset360ViewModel.ts` | 4 | 4 | 5 | ✓ | Stateless ViewModel composes injected service and host-synced state. |
| `src/features/asset360/useAsset360ViewModel.test.tsx` | 5 | 5 | 5 | N/A | Covers loading, success, errors, selection, and debounce. |
| `src/features/asset360/state/Asset360StateProvider.tsx` | 5 | 5 | 5 | ✓ | Validates delayed host state and preserves user updates. |
| `src/features/asset360/state/Asset360StateProvider.test.tsx` | 5 | 5 | 5 | N/A | Covers seed, delayed seed, and update races. |
| `src/features/asset360/services/CdmService.ts` | 5 | 5 | N/A | N/A | Narrow interface contract. |
| `src/features/asset360/services/types.ts` | 5 | 5 | N/A | N/A | Type-only domain contracts. |
| `src/features/asset360/services/CdmApiService.ts` | 4 | 4 | 4 | ✓ | SDK-only, filtered, and bounded; related UI reads use `instances.list`. |
| `src/features/asset360/services/CdmApiService.test.ts` | 3 | 4 | 3 | N/A | Broad service coverage; large SDK mock relies on a double cast. |
| `src/features/asset360/components/Asset360View.tsx` | 5 | 4 | 5 | ✓ | View delegates business logic to the ViewModel. |
| `src/features/asset360/components/Asset360View.test.tsx` | 5 | 4 | 3 | N/A | Composition coverage; module mocks lack explanations. |
| `src/features/asset360/components/AssetOverview.tsx` | 5 | 5 | 5 | ✓ | Aura states and accessible hierarchy display. |
| `src/features/asset360/components/AssetOverview.test.tsx` | 5 | 5 | 5 | N/A | Covers loading, error, and content. |
| `src/features/asset360/components/AssetSearch.tsx` | 5 | 5 | 5 | ✓ | Accessible Aura search with complete states. |
| `src/features/asset360/components/AssetSearch.test.tsx` | 5 | 5 | 5 | N/A | Covers interaction and visible states. |
| `src/features/asset360/components/ActivitiesPanel.tsx` | 5 | 4 | 4 | ✓ | Complete states; custom table rather than an Aura data primitive. |
| `src/features/asset360/components/ActivitiesPanel.test.tsx` | 5 | 5 | 5 | N/A | Adequate state and rendering coverage. |
| `src/features/asset360/components/DocumentsPanel.tsx` | 5 | 4 | 4 | ✓ | Accessible preview action and clear states; custom table styling. |
| `src/features/asset360/components/DocumentsPanel.test.tsx` | 5 | 5 | 5 | N/A | Covers loading, error, empty, disabled, and preview behavior. |
| `src/features/asset360/components/FilePreviewDialog.tsx` | 5 | 4 | 4 | ✓ | Uses SDK provider; viewer is module-coupled. |
| `src/features/asset360/components/FilePreviewDialog.test.tsx` | 5 | 4 | 4 | N/A | Viewer mock includes a justification. |
| `src/features/asset360/components/TimeSeriesChart.tsx` | 5 | 4 | 4 | ⚠ | Presentational chart is only 50% line-covered. |
| `src/features/asset360/components/TimeSeriesChart.test.tsx` | 5 | 4 | 3 | N/A | Recharts mock lacks a justification. |
| `src/features/asset360/components/TimeSeriesPanel.tsx` | 5 | 4 | 4 | ✓ | Keyboard-operable selection and complete visible states. |
| `src/features/asset360/components/TimeSeriesPanel.test.tsx` | 5 | 5 | 5 | N/A | Covers states and keyboard interaction. |
| `src/cognite-file-viewer/CogniteFileViewer.tsx` | 2 | 3 | 3 | ✓ | 481-line multi-format viewer uses custom styles, controls, and fetches signed URLs. |
| `src/cognite-file-viewer/CogniteFileViewer.test.tsx` | 4 | 4 | 3 | N/A | Covers rendering and fetch failure paths; `react-pdf` mock is necessary but undocumented. |
| `src/cognite-file-viewer/DocumentAnnotationOverlay.tsx` | 3 | 4 | 4 | ✓ | Focused overlay geometry with hardcoded colors. |
| `src/cognite-file-viewer/DocumentAnnotationOverlay.test.tsx` | 4 | 5 | 4 | N/A | Covers transforms and overlay interaction. |
| `src/cognite-file-viewer/fileResolution.ts` | 4 | 4 | N/A | ✓ | Focused resolution and cache helpers; uses the SDK client's low-level `post` for an unsupported option. |
| `src/cognite-file-viewer/fileResolution.test.ts` | 5 | 5 | N/A | N/A | Tests native, preview, cache, and failure paths. |
| `src/cognite-file-viewer/index.ts` | 5 | 5 | N/A | N/A | Barrel exports only. |
| `src/cognite-file-viewer/mimeTypes.ts` | 4 | 5 | N/A | ✓ | Pure MIME mapping with full line coverage. |
| `src/cognite-file-viewer/mimeTypes.test.ts` | 5 | 5 | N/A | N/A | Comprehensive MIME behavior coverage. |
| `src/cognite-file-viewer/types.ts` | 4 | 5 | N/A | N/A | Type-only viewer contracts. |
| `src/cognite-file-viewer/useDocumentAnnotations.ts` | 4 | 4 | 3 | ✓ | Query filtering and explicit 10,000-item cap prevent unbounded loads; no shared task runner or retry policy. |
| `src/cognite-file-viewer/useDocumentAnnotations.test.ts` | 4 | 4 | 3 | N/A | Covers pagination and cap; SDK mocks use unsafe double casts. |
| `src/cognite-file-viewer/useFileResolver.ts` | 4 | 4 | 3 | ✓ | Effect cancellation is correct; resolution dependency is module-coupled. |
| `src/cognite-file-viewer/useFileResolver.test.ts` | 4 | 4 | 3 | N/A | Covers success, error, and stale result paths with unsafe SDK double casts. |
| `src/cognite-file-viewer/useViewport.ts` | 3 | 4 | 4 | ⚠ | Event cleanup is present; gesture branches are 78.51% line-covered. |
| `src/cognite-file-viewer/useViewport.test.tsx` | 4 | 4 | 3 | N/A | Exercises resize, zoom, and pan; DOM mocks use unsafe double casts. |

Production coverage includes all production `.ts`/`.tsx` files except `src/main.tsx`; test files and declaration-only files are excluded.
