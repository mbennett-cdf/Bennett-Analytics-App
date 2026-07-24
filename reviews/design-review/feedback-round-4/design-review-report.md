# Design Review — Bennett Analytics App — round 4

## User and tasks

- **Primary user:** Operations Analyst at an industrial facility. Reviews shift reports and alarms; when an asset is flagged, investigates its history, state, and documentation from a desktop or laptop with a large monitor.
- **Tasks evaluated:**
  1. Search for a specific piece of equipment by tag, name, or description.
  2. View connected live time-series data for the selected asset.
  3. Open an associated document (manual or P&ID) from the same page.
- **Context:** Experienced analyst under time pressure; desktop-first workflow; success = find asset in under 30 seconds, see live data, and open a document without leaving the app.

## Task walkthrough findings

Carried forward from round 3 (confirmed by user); no new UX blockers reported since the Aura token fix.

- **Task 1 — Search for equipment:** Completed in Fusion (`cdf-bootcamp-76-test`). Search dropdown appears, assets are selectable, and the overview loads without getting lost.
- **Task 2 — View time-series chart:** Completed. Time series list and chart render for the selected asset; first series auto-selects and datapoints display.
- **Task 3 — Open document preview:** Walked end-to-end. Documents tab lists linked files; preview affordance is visible but disabled when CDF has no uploaded bytes (`isUploaded: false`). Tooltip explains "File not yet uploaded to CDF." Navigation and labels are clear; the blocker is CDF data (file bytes / Files API upload), not app layout.

## Scores

| Question | Score | Rationale | Improvement note |
| --- | --- | --- | --- |
| Q1 Aura consistency | 4 | `@cognite/aura` ^0.2.0; 9 source files import Aura components. Probes: 0 hard-coded hex colors and 0 raw `rgb()`/`rgba()` in `src/`. File viewer default states use Tailwind token classes; annotation overlay uses Aura chart CSS variables. File viewer still uses inline `style={{}}` for pan/zoom/layout (acceptable for canvas-like rendering). | Consider migrating remaining layout inline styles to Tailwind where practical. |
| Q2 Navigation & hierarchy | 4 | Single-page Asset 360 with clear `<h1>`, search-driven flow, Aura tabs, and breadcrumb hierarchy on overview. All three tasks walked without navigation confusion. | — |
| Q3 Labels & language | 4 | Action-oriented labels ("Find equipment", "Preview file"); `Label` paired with search input; no vague Submit/OK buttons. Documents empty state explains `CogniteFile` + `assets` relation in plain terms. | Soften technical empty-state copy for non-admin analysts. |
| Q4 Feedback & validation | 4 | Shimmer skeletons, `ErrorState`, and loading states across search, panels, and chart. Disabled preview shows tooltip; resolver surfaces upload errors. Task 3 blocked on data, not silent failure. | Add inline row hint when preview is disabled (not only tooltip on hover). |
| Q5 Clickability | 4 | Zero `<div onClick>` anti-patterns; time-series rows use `role="button"` with keyboard support; preview button has hover/disabled states. | — |
| Q6 Error prevention | 5 | Read-only viewer with no destructive actions; no data loss risk. | N/A — no destructive actions. |
| Q7 Responsive | 4 | Desktop-first per App-Brief; `sm:` breakpoints and centered `max-w-3xl` layout. Viewport meta disables pinch-zoom (`user-scalable=no`). | Remove `maximum-scale=1.0, user-scalable=no` if zoom accessibility is required. |
| Q8 Empty states | 4 | Search, time series, activities, documents, and chart all have empty-state copy with next-step guidance. Task 3 confirmed list state works when files exist. | — |
| Q9 Performance | 4 | `TimeSeriesChart` and `FilePreviewDialog` lazy-loaded; TanStack Query with 300 ms debounced search; DMS lists capped. Related records still load eagerly on asset select (code-review 2.3). | Load related instances on demand instead of eagerly. |
| Q10 Accessibility | 4 | 17 `aria-label` usages; combobox roles on search; file-viewer images use `alt=""` (decorative); `focus-visible` on clear-search. Viewport zoom disabled. | Allow zoom in viewport meta; run axe scan on document preview dialog. |

## Summary

- Average score: 4.1
- Quality level: Good — launch with minor fixes

## Must Fix (any score < 3)

- None.

## Should Fix (any score 3 – 3.7)

- None.

## Nice to Fix (any score 3.8 – 4.4)

- Q1: Migrate remaining file-viewer layout inline styles to Tailwind where practical.
- Q3: Simplify documents empty-state copy for non-technical users.
- Q4: Show persistent inline message when preview is disabled (upload pending).
- Q7: Remove `user-scalable=no` from `index.html` viewport meta if mobile/zoom accessibility matters.
- Q9: Load related time series, activities, and files on demand rather than eagerly.
- Q10: Allow viewport zoom; run axe on the running app including document preview.
