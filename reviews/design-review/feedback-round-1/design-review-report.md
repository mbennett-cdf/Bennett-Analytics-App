# Design Review — Bennett Analytics App — round 1

## User and tasks

- **Primary user:** Operations Analyst / Reliability Engineer at an industrial facility. Reviews shift reports and alarms; when an asset is flagged, investigates its history, state, and documentation from a desktop or laptop with a large monitor.
- **Tasks evaluated:**
  1. Search for a specific piece of equipment by tag, name, or description.
  2. View connected live time-series data for the selected asset.
  3. Open an associated document (manual or P&ID) from the same page.
- **Context:** Experienced analyst under time pressure; desktop-first workflow; success = end-to-end investigation without switching between siloed systems.

## Task walkthrough findings

- **Task 1 — Search for equipment:** Walkthrough blocked on first attempt — typing in the search box produced no visible dropdown. Root cause: Aura `<Command>` applies `overflow-hidden`, clipping the absolutely positioned results panel. Fixed in this round by adding `overflow-visible` to `AssetSearch`. Secondary gap: search API only queried `name` and `description` while the UI promises tag search; fixed by adding `tags` to search properties and a prefix fallback on `name` for exact equipment tags.
- **Task 2 — View time-series chart:** Not fully walked live (blocked by Task 1). Code review confirms Aura tabs, skeleton loaders, error states, empty chart message, and row selection with keyboard support (`tabIndex={0}`). Re-verify after search fix.
- **Task 3 — Open document preview:** Not fully walked live (blocked by Task 1). Code review confirms `DocumentsPanel` empty state, preview button with `aria-label`, lazy-loaded `FilePreviewDialog`, and error boundary fallback. Re-verify after search fix.

## Scores

| Question | Score | Rationale | Improvement note |
| --- | --- | --- | --- |
| Q1 Aura consistency | 3 | Asset 360 panels use Aura consistently; file viewer retains 3 inline hex colors in `CogniteFileViewer.tsx` and 7 raw `rgb()` annotation colors in `DocumentAnnotationOverlay.tsx`. | Replace file-viewer hardcoded colors with Aura tokens. |
| Q2 Navigation & hierarchy | 4 | Single-page Asset 360 with clear `<h1>`, search-driven flow, Aura tabs for data panels, and breadcrumb hierarchy on overview. Search dropdown clip was a critical navigation failure — now fixed. | Re-walk tasks 2–3 in Fusion after deploy. |
| Q3 Labels & language | 4 | Action-oriented labels ("Find equipment", "Preview file"); `Label` paired with input; no vague Submit/OK buttons. Placeholder mentions tags which now match search fields. | — |
| Q4 Feedback & validation | 4 | Loaders, shimmer skeletons, and `ErrorState` across search, panels, and app bootstrap. Host connection and SDK failures show user-visible alerts. Search clip was a UI bug, not missing feedback logic. | — |
| Q5 Clickability | 4 | Zero `<div onClick>` anti-patterns; hover transitions on table rows and icon buttons; `cursor-pointer` on file viewer pan. | — |
| Q6 Error prevention | 5 | Read-only viewer with no destructive actions; no data loss risk. | N/A — no destructive actions. |
| Q7 Responsive | 4 | Desktop-first per App-Brief; `sm:` breakpoints and centered `max-w-3xl` layout. Viewport meta disables pinch-zoom (`user-scalable=no`). | Remove `maximum-scale=1.0, user-scalable=no` if zoom accessibility is required. |
| Q8 Empty states | 4 | Documents, activities, time series, and search all have empty-state copy. Search empty state was invisible before overflow fix — now shows "No assets found for …". | — |
| Q9 Performance | 4 | `FilePreviewDialog` lazy-loaded; TanStack Query with 300 ms debounced search; DMS lists capped at 1,000 items; code-review 2.3/2.4 scored 4. | Load related instances on demand instead of eagerly. |
| Q10 Accessibility | 4 | Extensive `aria-label`, `sr-only`, and icon `aria-hidden`; decorative images use `alt=""`. Concerns: `focus:outline-none` on clear-search button without visible replacement; viewport zoom disabled. | Add `focus-visible` ring on clear button; allow zoom in viewport meta. |

## Summary

- Average score: 4.0
- Quality level: Good — launch with minor fixes

## Must Fix (any score < 3)

- None.

## Should Fix (any score 3 – 3.7)

- Q1 (3): Replace file-viewer hardcoded hex/rgb colors and inline styles with Aura tokens — `CogniteFileViewer.tsx`, `DocumentAnnotationOverlay.tsx`.

## Nice to Fix (any score 3.8 – 4.4)

- Q7: Remove `user-scalable=no` from `index.html` viewport meta if mobile/zoom accessibility matters.
- Q8/Q2: Re-walk tasks 2–3 in Fusion dev after search fix to confirm chart and document preview flows.
- Q9: Load related time series, activities, and files on demand rather than eagerly draining up to 1,000 items.
- Q10: Add `focus-visible` outline on the search clear button.
