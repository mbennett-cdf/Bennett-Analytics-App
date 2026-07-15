# Bennett Analytics App — Flows code review

This document is the platform review for Bennett Analytics App, conducted as part of the Cognite Flows app certification process.

## What this review covers

- **Protect the user and the customer** — no known bugs, correct SDK usage, healthy dependencies, adequate test coverage, and a clean codebase.
- **Protect Cognite services** — efficient DMS query patterns, server-side filtering, bounded pagination, and graceful rate-limit handling.
- **Protect the brand** — UI consistency with the Aura design system.

Scores are 1–5. A score of 1–2 on any criterion blocks approval. Score 3 is acceptable with tracked follow-up. Scores 4–5 are good.

## Path to approval

This review found **0 must-fix items**. The prior blockers are resolved: the project now type-checks and lints cleanly, and annotation reads have an explicit maximum. Six should-fix and three nice-to-fix follow-ups remain.

---

## Review details

### Summary

The app has a working Apps API authentication setup, host-synced Asset 360 state, focused services and ViewModel dependencies, and complete automated checks. All 159 tests pass with 91.32% line coverage, and dependency scanning finds no vulnerabilities. Approval is not blocked; the main follow-ups are failure containment for the host handshake, DMS query/retry refinements, and further Aura alignment in the file viewer.

### Reviewed commit

`294f13a9a3451db5b8d17dfcf0a4dae93d210e5d`

### Test coverage

- **Framework:** Vitest 4.1.8 with V8 coverage
- **Tests run:** 159 passed, 0 failed, 0 skipped (21 files)
- **Coverage:** Statements: 89.64% | Branches: 77.77% | Functions: 90.45% | Lines: **91.32%**
- **Notable gaps:** `TimeSeriesChart.tsx` (50% lines), `Asset360View.tsx` (60%), `DocumentsPanel.tsx` (76.47%), and `useViewport.ts` (78.51%).
- **Build/typecheck:** `npm run lint` and `tsc --noEmit` passed.

### Package & security summary

- **Total packages:** 11 dependencies, 25 devDependencies
- **Health:** 24 pass, 11 warn, 1 fail
- **Vulnerabilities:** 0 critical, 0 high, 0 moderate, 0 low
- Full details: see `review-packages.md`

### Scores

| Area | Criterion | Score | Notes |
| ---- | --------- | ----- | ----- |
| User & customer | 1.1 Known bugs | 4/5 | Core views have loading, error, and empty states; `connectToHostApp()` rejection has no user-visible recovery and there is no top-level render ErrorBoundary. |
| User & customer | 1.2 CDF via SDK | 5/5 | CDF traffic uses the official SDK, including the low-level SDK client call needed for extended file-download expiration; browser `fetch` only consumes resolved signed file URLs. |
| User & customer | 1.3 Packages | 3/5 | Audit is clean, but TypeScript is two major versions behind the reported latest release and several runtime/tooling majors await migration validation. |
| User & customer | 1.4 Tests & coverage | 5/5 | Full-scope coverage is 91.32% lines, above the 80% gate; 159 tests and lint/typecheck all pass. |
| User & customer | 1.5 Dead code | 4/5 | No unreachable pages or significant dead blocks found. The large file viewer and file-level lint disables increase maintenance cost. |
| User & customer | 1.6 Patterns & testability | 3/5 | Asset 360 uses a service interface, DI context, shared state, and ViewModel; file-viewer tests still use unsafe double casts and module mocks. |
| Cognite services | 2.1 DMS query patterns | 3/5 | Text search correctly uses `instances.search`, but asset-related time-series, activities, and files use `instances.list` in a read-heavy UI path. |
| Cognite services | 2.2 Server-side filter | 5/5 | DMS requests apply precise filters and limits server-side; client-side filtering is only applied to bounded annotation results. |
| Cognite services | 2.3 Limits & pages | 4/5 | Asset reads cap at 1,000 and annotations use 1,000-item pages with a 10,000-item/20-page cap; related records are still eagerly loaded. |
| Cognite services | 2.4 Call rate | 4/5 | Asset search is debounced by 300 ms and TanStack Query uses a stable shared client; selected assets trigger several concurrent reads. |
| Cognite services | 2.5 429 backoff | 3/5 | There is no bounded exponential backoff with jitter or `Retry-After` handling for throttled SDK calls. |
| Brand | 3.1 Aura | 3/5 | Asset 360 uses Aura consistently, while the file viewer retains custom controls, inline styles, and raw annotation colors. |

### Must fix before deploy

- [ ] None.

### Should fix before deploy

- [ ] Add a top-level React ErrorBoundary and handle `connectToHostApp()` rejection with a user-visible safe state — `src/App.tsx:74-82` — 1.1
- [ ] Plan and validate the TypeScript 5 → 7 migration, then review pending React, react-pdf, Aura, ESLint, and Vite major upgrades — `package.json` — 1.3
- [ ] Replace unsafe double-cast test doubles and undocumented module mocks with narrow interfaces or dependency injection — `src/cognite-file-viewer/*.test.ts(x)`, `src/host/HostApiContext.test.tsx` — 1.6
- [ ] Prefer `instances.query`, or document the exception, for asset-scoped time-series/activity/file reads — `src/features/asset360/services/CdmApiService.ts:118-135` — 2.1
- [ ] Add bounded exponential backoff with jitter and `Retry-After` support for 429 responses; introduce a shared CDF task runner if concurrency grows — `src/features/asset360/services/CdmApiService.ts`, `src/cognite-file-viewer/useDocumentAnnotations.ts` — 2.5
- [ ] Replace file-viewer hardcoded colors, inline fallback styles, and raw controls with Aura tokens/components where available — `src/cognite-file-viewer/CogniteFileViewer.tsx:24-42`, `src/cognite-file-viewer/DocumentAnnotationOverlay.tsx:9-41` — 3.1

### Nice to fix before deploy

- [ ] Split the 481-line multi-format file viewer into focused renderer components — `src/cognite-file-viewer/CogniteFileViewer.tsx` — 1.5
- [ ] Raise coverage for `TimeSeriesChart`, `Asset360View`, `DocumentsPanel`, and gesture paths in `useViewport` — coverage report — 1.4
- [ ] Load related instances on demand instead of eagerly draining up to 1,000 items per selected asset — `src/features/asset360/services/CdmApiService.ts:118-135` — 2.3

## Summary

- Must Fix open: 0
- Should Fix open: 6
- Nice Fix open: 3
