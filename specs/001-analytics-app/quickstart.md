# Quickstart: Asset 360

**Feature**: [spec.md](spec.md) | **Branch**: `001-analytics-app` | **Date**: 2026-07-07

## Prerequisites

- Node 20+ and npm 9+
- A CDF project with `cdf_cdm` space populated (e.g. `publicdatacdm`)
- `.env` file with credentials (see below)

## Development Setup

```bash
cd /path/to/Flows

npm install          # installs deps including recharts
npm run dev          # starts Vite dev server on http://localhost:5173
```

The Fusion host is mocked in local dev mode. The host API calls (`getAccessToken`, `syncInternalState`, etc.) go through the `@cognite/app-sdk` dev shim.

## Running Tests

```bash
npm test             # runs Vitest (all 53 tests; no network calls)
npm run lint         # ESLint on src/
```

## CDF Authentication

Set environment variables for local dev:

```
VITE_CDF_PROJECT=<your-project>
VITE_CDF_CLUSTER=<cluster>.cognitedata.com
VITE_CDF_CLIENT_ID=<oauth-client-id>
VITE_CDF_CLIENT_SECRET=<oauth-client-secret>
```

See `src/main.tsx` for how they are consumed. **Never commit `.env` files.**

## Key Files

| File | Purpose |
|------|---------|
| `src/App.tsx` | App root with providers |
| `src/features/asset360/components/Asset360View.tsx` | Top-level view |
| `src/features/asset360/useAsset360ViewModel.ts` | Business logic + React Query |
| `src/features/asset360/services/CdmApiService.ts` | CDF Data Modeling client |
| `src/features/asset360/state/Asset360StateProvider.tsx` | Host-synced shared state |

## Verifying the Feature

1. Open the app and type a CogniteAsset name in the search box.
2. Select a result — the overview card shows identity, tags, and hierarchy breadcrumb.
3. The Time Series panel lists all `CogniteTimeSeries` linked to the asset. Click one to render the 7-day chart.
4. The Activities panel lists recent `CogniteActivity` work orders sorted newest-first.
5. Reload — the same asset and selected series are restored from the URL.
6. Copy the URL and open in a new tab — state is preserved.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| No search results | `cdf_cdm` views not available in this project | Verify with `client.dataModels.retrieve(...)` |
| Empty time series list | `CogniteTimeSeries.assets` not linked | Check instances in `cdf_cdm` with `client.instances.list()` |
| Empty chart | Time-series data has no datapoints | Verify with `client.datapoints.retrieve({ items: [{ instanceId }] })` |
| Empty activities | No `CogniteActivity` instances in `cdf_cdm` | Normal if no work-order data loaded |
