# Implementation Plan: Asset 360 — P4 Documents

**Branch**: `001-analytics-app` | **Updated**: 2026-07-08 | **Spec**: [spec.md](spec.md)

---

## What was delivered (P1–P3)

| Story | Status | Key modules |
|-------|--------|-------------|
| P1 — Asset search + overview | ✅ Done | `AssetSearch`, `AssetOverview`, `CdmApiService.searchAssets/getAsset` |
| P2 — Time series list + chart | ✅ Done | `TimeSeriesPanel`, `TimeSeriesChart`, `CdmApiService.listTimeSeriesForAsset/getDatapoints` |
| P3 — Activities / work orders | ✅ Done | `ActivitiesPanel`, `CdmApiService.listActivitiesForAsset` |

---

## What this plan covers (P4)

**Goal**: Close the last silo from the App Brief — documents and P&ID diagrams — so the analyst can search an asset, inspect its sensor data, review work orders, and **preview related files** all from one page, without touching SharePoint or a network drive.

**Spec references**: FR-009, FR-010, FR-011, FR-012, User Story 4, SC-002.

**Deliverables**:
- `CogniteFile` data access via CDM `cdf_cdm/v1` (same `containsAny` pattern as P2/P3)
- `DocumentsPanel` — table listing files linked to the selected asset
- `FilePreviewDialog` — inline Aura `Dialog` with `CogniteFileViewer` (PDF, image, Office)
- New "Documents" tab in `Asset360View` (existing `Tabs`)
- `selectedFile` added to host-synced state (FR-012)
- `CogniteFileViewer` wired using `useCogniteSdk()` per CLAUDE.md §8

---

## Architecture

```
src/
├── cognite-file-viewer/              ← copied from integrate-file-viewer skill
│   ├── types.ts
│   ├── mimeTypes.ts
│   ├── fileResolution.ts
│   ├── useViewport.ts
│   ├── useFileResolver.ts
│   ├── useDocumentAnnotations.ts
│   ├── DocumentAnnotationOverlay.tsx
│   ├── CogniteFileViewer.tsx
│   └── index.ts
└── features/asset360/
    ├── services/
    │   ├── types.ts                  ← add CdmFile
    │   ├── CdmService.ts             ← add listFilesForAsset
    │   ├── CdmApiService.ts          ← implement listFilesForAsset
    │   └── CdmApiService.test.ts     ← new test cases
    ├── state/
    │   └── Asset360StateProvider.tsx ← add selectedFile: NodeRef | null
    ├── useAsset360ViewModel.ts       ← add file query + selectFile
    ├── useAsset360ViewModel.test.tsx ← new test cases
    └── components/
        ├── DocumentsPanel.tsx        ← new: file table + empty/loading states
        ├── DocumentsPanel.test.tsx   ← new
        ├── FilePreviewDialog.tsx     ← new: Dialog + CogniteFileViewer
        ├── FilePreviewDialog.test.tsx← new
        └── Asset360View.tsx          ← add Documents tab
```

---

## Data Access

### `CdmFile` type (add to `services/types.ts`)

```typescript
export interface CdmFile {
  space: string;
  externalId: string;
  internalId: number | null;      // classic CDF id — needed for internalId source fallback
  name: string;
  description: string | null;
  mimeType: string | null;
  isUploaded: boolean;
  uploadedTime: string | null;
  category: string | null;        // display label from CogniteFileCategory.name
  directory: string | null;
}
```

### `listFilesForAsset` (add to `CdmService.ts` interface)

```typescript
listFilesForAsset(ref: NodeRef, limit?: number): Promise<CdmFile[]>
```

### `CdmApiService` implementation

The query mirrors the existing `listTimeSeriesForAsset` / `listActivitiesForAsset` pattern:

```typescript
async listFilesForAsset(ref: NodeRef, limit = 50): Promise<CdmFile[]> {
  const result = await this.client.instances.list({
    instanceType: 'node',
    filter: {
      and: [
        { hasData: [{ type: 'view', space: 'cdf_cdm', externalId: 'CogniteFile', version: 'v1' }] },
        {
          containsAny: {
            property: ['cdf_cdm', 'CogniteFile/v1', 'assets'],
            values: [{ space: ref.space, externalId: ref.externalId }],
          },
        },
      ],
    },
    sources: [{ source: { type: 'view', space: 'cdf_cdm', externalId: 'CogniteFile', version: 'v1' } }],
    limit,
  });
  return result.items.map(parseCdmFile);
}
```

**`parseCdmFile` key mappings**:

| CDM property | `CdmFile` field | Notes |
|---|---|---|
| `name` | `name` | fallback `externalId` |
| `description` | `description` | nullable |
| `mimeType` | `mimeType` | nullable |
| `isUploaded` | `isUploaded` | default `false` |
| `uploadedTime` | `uploadedTime` | nullable ISO string |
| `category.name` | `category` | follow direct relation to `CogniteFileCategory`, read `name` |
| `directory` | `directory` | nullable |
| `node.instanceId` | `{ space, externalId }` | primary source for `CogniteFileViewer` |
| classic `id` | `internalId` | fallback for files not in data model |

**Source selection for `CogniteFileViewer`**:

```typescript
// Always prefer instanceId — enables P&ID annotation overlay
source={
  file.space && file.externalId
    ? { type: 'instanceId', space: file.space, externalId: file.externalId }
    : file.internalId
    ? { type: 'internalId', id: file.internalId }
    : null
}
```

---

## State Changes

### `Asset360State` (add `selectedFile`)

```typescript
export interface Asset360State {
  query: string;
  selectedAsset: NodeRef | null;
  activeTimeSeries: NodeRef | null;
  selectedFile: NodeRef | null;      // ← new
}
```

Update `DEFAULT_STATE`, `parseState`, and `isNodeRef` in `Asset360StateProvider.tsx` accordingly.

### ViewModel additions (`useAsset360ViewModel.ts`)

```typescript
// New query
const fileQuery = useQuery({
  queryKey: ['cdm', 'files', selectedAsset?.space, selectedAsset?.externalId],
  queryFn: () => service.listFilesForAsset(selectedAsset!),
  enabled: selectedAsset !== null,
});

// New selector
const selectFile = useCallback(
  (ref: NodeRef | null) => setState({ ...state, selectedFile: ref }),
  [state, setState]
);
```

**New `Asset360ViewModel` fields**:
```typescript
files: CdmFile[];
isLoadingFiles: boolean;
filesError: string | null;
selectedFile: NodeRef | null;
selectFile: (ref: NodeRef | null) => void;
```

Also update `selectAssetFromSearch` and `selectAsset` to reset `selectedFile: null` on asset change (same as `activeTimeSeries` reset today).

---

## UI Components

### `DocumentsPanel`

A table matching the conventions of `TimeSeriesPanel` and `ActivitiesPanel` — no own `Card` wrapper (lives inside `Asset360View`'s tabbed `Card`).

**Columns**: Name · Category · Type · Uploaded · Actions

**Aura components used**:

| Component | Purpose |
|-----------|---------|
| `Shimmer` | Table skeleton while `isLoadingFiles` |
| `Badge` | MIME type chip (e.g. "PDF", "Image") and category chip |
| `Button variant="ghost" size="icon-sm"` | Preview trigger per row — icon `IconEye` |
| `Tooltip / TooltipTrigger / TooltipContent` | "Preview file" tooltip on icon button |
| `ScrollArea` | Scroll container when > 8 rows |

**MIME type helper**:

```typescript
function mimeLabel(mimeType: string | null): string {
  if (!mimeType) return 'File';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return 'Image';
  if (mimeType.includes('word') || mimeType.includes('spreadsheet') || mimeType.includes('presentation'))
    return 'Office';
  if (mimeType === 'text/plain' || mimeType === 'text/csv') return 'Text';
  return 'File';
}
```

**Disabled preview rule**: if `file.isUploaded === false`, render the `Button` with `disabled` prop and a `Tooltip` explaining "File not yet uploaded to CDF".

**Shimmer skeleton** (4 rows matching column widths):

```tsx
{[1, 2, 3, 4].map((i) => (
  <div key={i} className="flex gap-4 px-4 py-3">
    <Shimmer className="h-4 w-2/5" />
    <Shimmer className="h-4 w-1/6" />
    <Shimmer className="h-4 w-1/8" />
    <Shimmer className="h-4 w-1/6" />
    <Shimmer className="h-4 w-8" />
  </div>
))}
```

---

### `FilePreviewDialog`

An Aura `Dialog` that renders `CogniteFileViewer`. Opens when `selectedFile` is non-null; closes by calling `selectFile(null)`.

**Aura components used**:

| Component | Purpose |
|-----------|---------|
| `Dialog / DialogContent` | Modal overlay — use `className="max-w-5xl"` for wide layout |
| `DialogHeader / DialogTitle` | Shows file name |
| `DialogClose` | × button in header |
| `Button variant="outline" size="sm"` | Pagination (previous/next page) for PDFs |
| `Separator` | Between header and viewer |
| `Badge` | Page counter ("3 / 12") |
| `Loader` | Passed as `renderLoading` to `CogniteFileViewer` |

**SDK injection**: call `useCogniteSdk()` (from `@cognite/app-sdk/react`) directly inside `FilePreviewDialog` — per CLAUDE.md §8, nested components get the client this way.

**Controlled state** (local to `FilePreviewDialog`, reset when source changes — per file-viewer skill guidance):

```typescript
const [page, setPage] = useState(1);
const [numPages, setNumPages] = useState(0);
const [zoom, setZoom] = useState(1);

// Reset on file change
useEffect(() => {
  setPage(1); setNumPages(0); setZoom(1);
}, [file.space, file.externalId]);
```

**Note on local-only state**: page, zoom, numPages are transient UI state — they do NOT belong in host-synced state (`selectedFile` is synced, but the viewport state is not per CLAUDE.md §2).

**Minimal structure**:

```tsx
<Dialog open={!!selectedFile} onOpenChange={(open) => !open && selectFile(null)}>
  <DialogContent className="max-w-5xl h-[90vh] flex flex-col gap-0 p-0">
    <DialogHeader className="px-6 py-4 flex-shrink-0">
      <DialogTitle>{file.name}</DialogTitle>
      {numPages > 0 && (
        <div className="flex items-center gap-2 mt-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>‹</Button>
          <Badge variant="mountain" background>{page} / {numPages}</Badge>
          <Button variant="outline" size="sm" disabled={page >= numPages} onClick={() => setPage(p => p + 1)}>›</Button>
        </div>
      )}
    </DialogHeader>
    <Separator />
    <div className="flex-1 overflow-hidden">
      <CogniteFileViewer
        source={viewerSource}
        client={sdk}
        page={page}
        onPageChange={setPage}
        onDocumentLoad={({ numPages }) => setNumPages(numPages)}
        zoom={zoom}
        onZoomChange={setZoom}
        style={{ width: '100%', height: '100%' }}
        renderLoading={() => <div className="flex h-full items-center justify-center"><Loader /></div>}
        renderError={(e) => <p className="p-4 text-sm text-destructive-foreground">{e.message}</p>}
      />
    </div>
  </DialogContent>
</Dialog>
```

---

### `Asset360View` — add Documents tab

Add a fourth `TabsTrigger` / `TabsPanel` alongside the existing Time Series and Activities tabs:

```tsx
<TabsTrigger value="documents">
  Documents
  {vm.files.length > 0 && <Count className="ml-1.5">{vm.files.length}</Count>}
</TabsTrigger>
...
<TabsPanel value="documents">
  <DocumentsPanel
    files={vm.files}
    isLoading={vm.isLoadingFiles}
    error={vm.filesError}
    selectedFile={vm.selectedFile}
    onPreview={vm.selectFile}
  />
  <FilePreviewDialog
    file={vm.files.find(f => f.space === vm.selectedFile?.space && f.externalId === vm.selectedFile?.externalId) ?? null}
    onClose={() => vm.selectFile(null)}
  />
</TabsPanel>
```

---

## `CogniteFileViewer` Setup

Follow the `integrate-file-viewer` skill exactly:

1. **Install `react-pdf`**: `npm install react-pdf@^9.1.1`
2. **Copy source files** from the skill's `code/` directory into `src/cognite-file-viewer/`
3. **Update `vite.config.ts`** — add `optimizeDeps: { exclude: ['pdfjs-dist'] }`

The skill notes that `useDune()` is its example pattern for getting the SDK. In this app, use `useCogniteSdk()` from `@cognite/app-sdk/react` instead — it is the equivalent hook per CLAUDE.md §8.

---

## Ordered Task List

Tasks are sequenced so each step can be built, tested, and committed independently (Conventional Commits, green lint+tests at each step).

### Layer 1 — Type + Service (no UI)

| # | Task | Files | Commit type |
|---|------|-------|-------------|
| 1 | Add `CdmFile` interface to `types.ts` | `services/types.ts` | `feat(files)` |
| 2 | Add `listFilesForAsset` to `CdmService` interface | `services/CdmService.ts` | `feat(files)` |
| 3 | Write tests for `listFilesForAsset` in `CdmApiService.test.ts` (correct filter, response parsing, error) | `services/CdmApiService.test.ts` | `test(files)` |
| 4 | Implement `listFilesForAsset` in `CdmApiService.ts` until tests pass | `services/CdmApiService.ts` | `feat(files)` |

### Layer 2 — State + ViewModel

| # | Task | Files | Commit type |
|---|------|-------|-------------|
| 5 | Add `selectedFile: NodeRef \| null` to `Asset360State`; update `parseState`, `DEFAULT_STATE`, reset in `selectAssetFromSearch` and `selectAsset` | `state/Asset360StateProvider.tsx` | `feat(files)` |
| 6 | Write ViewModel tests: file loading, error, `selectFile` selector, file reset on asset change | `useAsset360ViewModel.test.tsx` | `test(files)` |
| 7 | Add `fileQuery`, `selectFile`, and new ViewModel fields to `useAsset360ViewModel.ts` until tests pass | `useAsset360ViewModel.ts` | `feat(files)` |

### Layer 3 — File Viewer Setup

| # | Task | Files | Commit type |
|---|------|-------|-------------|
| 8 | Install `react-pdf`; copy `CogniteFileViewer` source from skill into `src/cognite-file-viewer/` | `src/cognite-file-viewer/*`, `package.json` | `build(files)` |
| 9 | Add `optimizeDeps.exclude: ['pdfjs-dist']` to `vite.config.ts` | `vite.config.ts` | `build(files)` |

### Layer 4 — UI Components

| # | Task | Files | Commit type |
|---|------|-------|-------------|
| 10 | Write `DocumentsPanel.test.tsx` (table renders, MIME badges, preview button, disabled state, Shimmer, empty state, error) | `components/DocumentsPanel.test.tsx` | `test(files)` |
| 11 | Build `DocumentsPanel.tsx` until tests pass | `components/DocumentsPanel.tsx` | `feat(files)` |
| 12 | Write `FilePreviewDialog.test.tsx` (renders with correct source, close button calls `onClose`, disabled for null file) | `components/FilePreviewDialog.test.tsx` | `test(files)` |
| 13 | Build `FilePreviewDialog.tsx` until tests pass | `components/FilePreviewDialog.tsx` | `feat(files)` |

### Layer 5 — Integration

| # | Task | Files | Commit type |
|---|------|-------|-------------|
| 14 | Add Documents tab and `FilePreviewDialog` to `Asset360View.tsx`; update `Asset360View.test.tsx` integration test to verify Documents tab renders and contains a file row | `components/Asset360View.tsx`, `components/Asset360View.test.tsx` | `feat(files)` |
| 15 | Run full test suite; fix any regressions | all | — |
| 16 | Run `eslint src/` — resolve any `aura/no-overriding-styles` warnings | all | `style` |

---

## Test Plan

| File | Required cases |
|------|---------------|
| `CdmApiService.test.ts` | `listFilesForAsset`: correct `containsAny` filter on `CogniteFile/v1 assets`; parses `name`, `mimeType`, `isUploaded`, `category`, `directory`; throws on non-OK status |
| `useAsset360ViewModel.test.tsx` | Files load for selected asset; `filesError` set on rejection; `selectFile` updates `selectedFile`; `selectedFile` resets to `null` when asset changes |
| `DocumentsPanel.test.tsx` | Table renders rows with name, MIME badge, category badge; Preview button calls `onPreview`; disabled (with tooltip) when `isUploaded: false`; Shimmer while loading; empty state; error state |
| `FilePreviewDialog.test.tsx` | Does not render when `file` is null; renders `DialogTitle` with file name; calls `onClose` when dialog closes |
| `Asset360View.test.tsx` | Documents tab trigger is present after asset selection; switching to Documents tab renders file rows from service mock |

---

## Aura Component Map

| Location | Component(s) | Purpose |
|----------|-------------|---------|
| `DocumentsPanel` | `Shimmer` | Skeleton rows while loading |
| `DocumentsPanel` | `Badge` | MIME type chip, category chip |
| `DocumentsPanel` | `Button variant="ghost" size="icon-sm"` | Preview trigger |
| `DocumentsPanel` | `Tooltip / TooltipTrigger / TooltipContent` | Hover label on preview button |
| `DocumentsPanel` | `ScrollArea` | Scrollable list beyond 8 rows |
| `FilePreviewDialog` | `Dialog / DialogContent / DialogHeader / DialogTitle / DialogClose` | Modal shell |
| `FilePreviewDialog` | `Separator` | Header / viewer divider |
| `FilePreviewDialog` | `Button variant="outline" size="sm"` | PDF pagination |
| `FilePreviewDialog` | `Badge` | Page counter |
| `FilePreviewDialog` | `Loader` | Viewer loading state (`renderLoading`) |
| `Asset360View` | `Count` | Document count badge on the tab trigger |

---

## Constitution Check

| Rule | How P4 meets it |
|------|----------------|
| Aura-first UI | All new UI uses Aura components per the map above; no raw HTML styling |
| Host-synced state | `selectedFile` added to `Asset360State` and synced via `onStateChange` |
| Injected services | `listFilesForAsset` injected through existing `useCdmService()` context |
| Stateless ViewModel | `fileQuery` uses React Query + shared `Asset360StateProvider`; no `useState` in ViewModel |
| Test-first | Tests written before implementation at each layer |
| No `any` / `as` | `parseCdmFile` uses type guards matching `parseCdmAsset` / `parseCdmActivity` patterns |
| SDK access | `useCogniteSdk()` called inside `FilePreviewDialog` per CLAUDE.md §8 |

---

## Open Questions

1. **CogniteFileCategory relation**: the `category` property is a `direct (CogniteFileCategory)` — to get the display label, either include it as a nested source in the `list` call, or resolve it with a second lookup. If `CogniteFileCategory` is in the same `cdf_cdm` space, a single `instances.list` with both sources is cleaner. Verify against live data before implementing.

2. **`internalId` availability**: The `CogniteFileViewer` can fall back to classic internal id, but `client.instances.list` returns node refs only. If a file has no `instanceId` in the data model and we need the internal integer id for the fallback, a separate `files.list` call filtered by externalId would be required. Decide at implementation time based on what the live project actually has.

3. **Annotation overlays**: P&ID diagrams in the `publicdatacdm` project may have `CogniteDiagramAnnotation` edges. If they do, enabling `onAnnotationClick` in `FilePreviewDialog` to navigate between linked files would be a natural follow-up. Leave the prop wired (`showAnnotations={true}`) so it activates automatically.
