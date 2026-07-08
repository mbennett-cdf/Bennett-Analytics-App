# CDF Data Model: Asset 360

**Feature**: [spec.md](spec.md) | **Date**: 2026-07-07 | **Status**: Implemented

## Spaces

| Space | Purpose | Owner |
|-------|---------|-------|
| `cdf_cdm` | Source of asset, time series, and activity instances | Cognite (system-managed CDM) |

## Data Models Used

| Data Model | Space | Version | Role |
|------------|-------|---------|------|
| `CogniteCore` | `cdf_cdm` | `v1` | read |

## Views

### CogniteAsset (Space: `cdf_cdm`, Version: `v1`)

- **Role**: read

**Properties used**:

| Property | Type | Description | Required by feature |
|----------|------|-------------|---------------------|
| `name` | text | Equipment name/tag | yes |
| `description` | text | Asset description | yes |
| `tags` | text[] | Tags | no |
| `parent` | direct (CogniteAsset) | Parent node ref | no |
| `root` | direct (CogniteAsset) | Root of hierarchy | no |
| `path` | direct[] (CogniteAsset) | Ancestor path | no |

**Filters applied**: `instances.search()` on `name` and `description`.

---

### CogniteTimeSeries (Space: `cdf_cdm`, Version: `v1`)

- **Role**: read (metadata via DM; datapoints via TS API bridge)

**Properties used**:

| Property | Type | Description | Required by feature |
|----------|------|-------------|---------------------|
| `name` | text | Series name | yes |
| `description` | text | Series description | no |
| `unit` | direct (CogniteUnit) | Unit shown on chart | no |
| `type` | enum (numeric/string/state) | Determines chart type | no |
| `assets` | direct[] (CogniteAsset) | Relation to containing asset | yes |

**Filters applied**: `containsAny` on `assets` for the selected asset ref.

---

### CogniteActivity (Space: `cdf_cdm`, Version: `v1`)

- **Role**: read

**Properties used**:

| Property | Type | Description | Required by feature |
|----------|------|-------------|---------------------|
| `name` | text | Work order title | yes |
| `description` | text | Activity description | yes |
| `startTime` | timestamp | Actual start | yes |
| `endTime` | timestamp | Actual end | yes |
| `scheduledStartTime` | timestamp | Planned start (fallback) | no |
| `scheduledEndTime` | timestamp | Planned end (fallback) | no |
| `assets` | direct[] (CogniteAsset) | Relation to containing asset | yes |

**Filters applied**: `containsAny` on `assets`; sorted by `startTime` descending.

---

### CogniteFile (Space: `cdf_cdm`, Version: `v1`) *(P4)*

- **Role**: read

**Properties used**:

| Property | Type | Description | Required by feature |
|----------|------|-------------|---------------------|
| `name` | text | File name shown in the documents table | yes |
| `description` | text | File description | no |
| `mimeType` | text | MIME type (`application/pdf`, `image/jpeg`, …); drives the type badge and preview capability | yes |
| `isUploaded` | boolean | Whether file content is available in CDF; gates the Preview button | yes |
| `uploadedTime` | timestamp | When the upload completed; shown as a date in the list | no |
| `category` | direct (CogniteFileCategory) | Document category (P&ID, Manual, Certificate…); shown as a badge | no |
| `directory` | text | Source-system directory path; shown as secondary metadata | no |
| `assets` | direct[] (CogniteAsset) | Relation used to find files for the selected asset | yes |

**Filters applied**: `containsAny` on `assets` for the selected asset ref — same pattern as `CogniteTimeSeries` and `CogniteActivity`.

**Preview**: content is rendered using `CogniteFileViewer` (local copy in `src/cognite-file-viewer/`). Prefer `instanceId` source to enable P&ID annotation overlays; fall back to `internalId` for classic CDF files.

## Relationships / Edges

| From Type | Relation | To Type | Description |
|-----------|----------|---------|-------------|
| CogniteTimeSeries | `assets` | CogniteAsset | Traversed from asset to its time series |
| CogniteActivity | `assets` | CogniteAsset | Traversed from asset to its work orders |
| CogniteFile | `assets` | CogniteAsset | Traversed from asset to its documents |

## Access Control

- **Read**: `cdf_cdm` space — `CogniteAsset`, `CogniteTimeSeries`, `CogniteActivity`, `CogniteFile` views + time-series datapoints via TS API.
- **Write**: none.
