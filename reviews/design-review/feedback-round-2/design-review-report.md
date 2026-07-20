# Design Review — Bennett Analytics App — round 2

## User and tasks

- **Primary user:** Operations Analyst / Reliability Engineer at an industrial facility. Reviews shift reports and alarms; when an asset is flagged, investigates its history, state, and documentation from a desktop or laptop with a large monitor.
- **Tasks evaluated:**
  1. Search for a specific piece of equipment by tag, name, or description.
  2. View connected live time-series data for the selected asset.
  3. Open an associated document (manual or P&ID) from the same page.
- **Context:** Experienced analyst under time pressure; desktop-first workflow; success = end-to-end investigation without switching between siloed systems.

## Task walkthrough findings

- **Task 1 — Search for equipment:** Completed in Fusion (`cdf-bootcamp-76-test`). Search dropdown appears, assets are selectable, and overview loads. Prior Aura Command clipping and host-sync issues are resolved.
- **Task 2 — View time-series chart:** Completed. Time series list appears for assets without DM `assets` links (name/tag fallback). Chart auto-selects the first series and renders datapoints after classic TS identifier resolution (`:good` suffix handling). User confirmed the flow works.
- **Task 3 — Open document preview:** Not walked in this round. Code review confirms `DocumentsPanel` empty state, preview affordance, lazy `FilePreviewDialog`, and error boundary — verify in Fusion before certification submit.

## Scores

| Question | Score | Rationale | Improvement note |
| --- | --- | --- | --- |
| Q1 Aura consistency | 3 | Asset 360 panels use Aura consistently; file viewer retains 3 inline hex colors in `CogniteFileViewer.tsx` and 7 raw `rgb()` annotation colors in `DocumentAnnotationOverlay.tsx`. | Replace file-viewer hardcoded colors with Aura tokens. |
| Q2 Navigation & hierarchy | 4 | Single-page Asset 360 with clear `<h1>`, search-driven flow, Aura tabs for data panels, and breadcrumb hierarchy on overview. Tasks 1–2 walked successfully without getting lost. | Walk Task 3 (document preview) in Fusion. |
| Q3 Labels & language | 4 | Action-oriented labels ("Find equipment", "Preview file"); `Label` paired with search input; no vague Submit/OK buttons. | — |
| Q4 Feedback & validation | 4 | Loaders, shimmer skeletons, and `ErrorState` across search, panels, and chart. Missing time series IDs no longer surface raw 400 errors to users. | — |
| Q5 Clickability | 4 | Zero `<div onClick>` anti-patterns; time-series rows use `role="button"` with keyboard support and hover highlight; file viewer pan uses `cursor-pointer`. | — |
| Q6 Error prevention | 5 | Read-only viewer with no destructive actions; no data loss risk. | N/A — no destructive actions. |
| Q7 Responsive | 4 | Desktop-first per App-Brief; `sm:` breakpoints and centered `max-w-3xl` layout. Viewport meta disables pinch-zoom (`user-scalable=no`). | Remove `maximum-scale=1.0, user-scalable=no` if zoom accessibility is required. |
| Q8 Empty states | 4 | Search, time series, activities, documents, and chart all have empty-state copy. Document preview flow not walkthrough-verified. | Walk Task 3 to confirm documents empty state and preview UX. |
| Q9 Performance | 4 | `TimeSeriesChart` and `FilePreviewDialog` lazy-loaded; TanStack Query with 300 ms debounced search; DMS lists capped. Related records still load eagerly on asset select. | Load related instances on demand instead of eagerly. |
| Q10 Accessibility | 4 | Extensive `aria-label`, combobox roles on search, decorative images use `alt=""`, `focus-visible` on clear-search button. Viewport zoom disabled. | Allow zoom in viewport meta; run axe scan on document preview. |

## Summary

- Average score: 4.0
- Quality level: Good — launch with minor fixes

## Must Fix (any score < 3)

- None.

## Should Fix (any score 3 – 3.7)

- Q1 (3): Replace file-viewer hardcoded hex/rgb colors and inline styles with Aura tokens — `CogniteFileViewer.tsx`, `DocumentAnnotationOverlay.tsx`.

## Nice to Fix (any score 3.8 – 4.4)

- Q2/Q8: Walk Task 3 in Fusion dev — confirm document list and inline preview.
- Q7: Remove `user-scalable=no` from `index.html` viewport meta if mobile/zoom accessibility matters.
- Q9: Load related time series, activities, and files on demand rather than eagerly draining up to 1,000 items.
- Q10: Allow viewport zoom; run axe on the running app including document preview.
