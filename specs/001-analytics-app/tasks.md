# Tasks: Asset 360 — P4 Documents

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Stories**: FR-009–FR-012, User Story 4

---

## Layer 1 — Type + Service

- [ ] **T-01** Add `CdmFile` interface to `src/features/asset360/services/types.ts`
  - Fields: `space`, `externalId`, `internalId: number | null`, `name`, `description`, `mimeType`, `isUploaded`, `uploadedTime`, `category`, `directory`

- [ ] **T-02** Add `listFilesForAsset(ref: NodeRef, limit?: number): Promise<CdmFile[]>` to `src/features/asset360/services/CdmService.ts`

- [ ] **T-03** Write tests for `listFilesForAsset` in `src/features/asset360/services/CdmApiService.test.ts`
  - Constructs the correct `containsAny` filter on `['cdf_cdm', 'CogniteFile/v1', 'assets']`
  - Parses `name`, `mimeType`, `isUploaded`, `uploadedTime`, `category`, and `directory` from the API response
  - Defaults `isUploaded` to `false` when the property is absent
  - Throws (rejects) when `client.instances.list` rejects

- [ ] **T-04** Implement `listFilesForAsset` in `src/features/asset360/services/CdmApiService.ts`
  - `hasData` + `containsAny` filter (matches pattern of `listTimeSeriesForAsset`)
  - `parseCdmFile` uses type guards — no `as` casts
  - All T-03 tests pass; `npm test` green

---

## Layer 2 — State + ViewModel

- [ ] **T-05** Add `selectedFile: NodeRef | null` to `Asset360State` in `src/features/asset360/state/Asset360StateProvider.tsx`
  - Add `selectedFile: null` to `DEFAULT_STATE`
  - Parse and validate in `parseState` (reuse existing `isNodeRef` guard)
  - Reset `selectedFile` to `null` in `selectAssetFromSearch` and `selectAsset` (same as `activeTimeSeries` today)

- [ ] **T-06** Write new ViewModel tests in `src/features/asset360/useAsset360ViewModel.test.tsx`
  - `files` is populated when `listFilesForAsset` resolves for the selected asset
  - `filesError` is set when `listFilesForAsset` rejects
  - `selectFile(ref)` updates `selectedFile` in state
  - `selectedFile` resets to `null` when a new asset is selected

- [ ] **T-07** Add file query and selector to `src/features/asset360/useAsset360ViewModel.ts`
  - `fileQuery` using `useQuery` — `queryKey: ['cdm', 'files', space, externalId]`, `enabled: selectedAsset !== null`
  - `selectFile` callback updates `selectedFile` via `setState`
  - Expose `files`, `isLoadingFiles`, `filesError`, `selectedFile`, `selectFile` in the return value
  - Add `CdmFile` to imports from `./services/types`
  - All T-06 tests pass; `npm test` green

---

## Layer 3 — File Viewer Setup

- [ ] **T-08** Install `react-pdf` and copy `CogniteFileViewer` into the project
  - `npm install react-pdf@^9.1.1`
  - Read the `integrate-file-viewer` skill (`/Users/michael.bennett@cognitedata.com/work/Flows/.claude/skills/integrate-file-viewer/SKILL.md`) and follow it
  - Copy skill source files into `src/cognite-file-viewer/`: `types.ts`, `mimeTypes.ts`, `fileResolution.ts`, `useViewport.ts`, `useFileResolver.ts`, `useDocumentAnnotations.ts`, `DocumentAnnotationOverlay.tsx`, `CogniteFileViewer.tsx`, `index.ts`
  - **SDK note**: the skill uses `useDune()` for its example; in this app substitute `useCogniteSdk()` from `@cognite/app-sdk/react` wherever the skill passes the client to the viewer

- [ ] **T-09** Update `vite.config.ts` — add `optimizeDeps: { exclude: ['pdfjs-dist'] }`

---

## Layer 4 — UI Components

- [ ] **T-10** Write `src/features/asset360/components/DocumentsPanel.test.tsx`
  - Table renders one row per file with name, MIME badge, category badge, and upload date
  - "Preview" `Button` calls `onPreview` with the correct `NodeRef`
  - "Preview" `Button` is `disabled` when `file.isUploaded === false`
  - Tooltip on disabled button reads "File not yet uploaded to CDF"
  - Shows 4 `Shimmer` skeleton rows while `isLoading` is true
  - Shows empty-state text when `files` is empty and not loading
  - Shows error message when `error` is non-null

- [ ] **T-11** Build `src/features/asset360/components/DocumentsPanel.tsx` until T-10 tests pass
  - Aura components: `Shimmer`, `Badge`, `Button` (ghost / icon-sm), `Tooltip` / `TooltipTrigger` / `TooltipContent`, `ScrollArea`
  - `mimeLabel` helper (`application/pdf` → "PDF", `image/*` → "Image", Office MIME types → "Office", etc.)
  - Columns: Name · Category · Type · Uploaded · (Preview action)

- [ ] **T-12** Write `src/features/asset360/components/FilePreviewDialog.test.tsx`
  - Dialog is not in the DOM (or not visible) when `file` is `null`
  - `DialogTitle` contains the file name when `file` is non-null
  - Clicking close (or `onOpenChange(false)`) calls `onClose`

- [ ] **T-13** Build `src/features/asset360/components/FilePreviewDialog.tsx` until T-12 tests pass
  - Aura components: `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogClose`, `Separator`, `Button` (outline / sm), `Badge`, `Loader`
  - `useCogniteSdk()` called inside the component for the viewer `client` prop (CLAUDE.md §8)
  - Source resolution: prefer `instanceId` → fall back to `internalId`; pass `null` (viewer shows error) if neither is present
  - Local `useState` for `page`, `numPages`, `zoom` — reset via `useEffect` when the file identity changes
  - `showAnnotations={true}` wired so P&ID overlays activate automatically when the server provides them

---

## Layer 5 — Integration

- [ ] **T-14** Add Documents tab to `src/features/asset360/components/Asset360View.tsx`
  - New `TabsTrigger value="documents"` with a `Count` badge showing `vm.files.length` when > 0
  - New `TabsPanel value="documents"` rendering `<DocumentsPanel>` and `<FilePreviewDialog>`
  - Wire all ViewModel props: `files`, `isLoadingFiles`, `filesError`, `selectedFile`, `selectFile`

- [ ] **T-15** Update `src/features/asset360/components/Asset360View.test.tsx`
  - Extend mock service to return an array of `CdmFile` objects
  - Assert the Documents tab trigger is visible after an asset is selected
  - Click the Documents tab and assert at least one file row appears

- [ ] **T-16** Run full test suite — `npm test`
  - All tests pass; fix any regressions before moving on

- [ ] **T-17** Run `npx eslint src/` — resolve any new linter warnings
  - Pay attention to `aura/no-overriding-styles` and import-order rules

---

## Acceptance Checklist (from spec FR-009–FR-012)

- [ ] Files linked to the selected asset appear in the Documents tab with name, MIME type badge, category badge, and upload date (FR-009)
- [ ] Clicking "Preview" on an uploaded file opens the inline viewer and renders the document without navigation (FR-010)
- [ ] The "Preview" button is disabled (with tooltip) for files where `isUploaded === false` (FR-011)
- [ ] Reloading the page with a `selectedFile` in the URL restores the preview (FR-012)
