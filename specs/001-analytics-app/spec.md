# Feature Specification: Bennett Analytics App — Asset 360

**Feature Branch**: `001-analytics-app`
**Created**: 2026-07-07
**Status**: Draft
**Input**: App Brief: "As an Operations Analyst, I want to search for a specific piece of equipment and instantly see its connected time series data, recent work orders, and related documents in one unified view, so that I can quickly understand its status without switching between five different systems."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Search an asset and see a unified overview (Priority: P1)

An Operations Analyst has been handed an equipment tag (e.g. `PUMP-101`) after it was flagged in the morning shift report. They type the tag into a single search box and land on one page that shows the asset's identity (name, description, tags), its place in the hierarchy, and entry points to its sensor data and work history — without logging into a separate historian, SAP, or SharePoint.

**Why this priority**: This is the core of the "Asset 360" value case. Without asset search resolving to a single overview page, none of the other value (time series, work orders, documents) is reachable. It is the minimum slice that replaces the "data detective" workflow described in the brief.

**Independent Test**: Search for a known equipment tag and confirm a single overview page renders the asset's name, description, tags, and hierarchy context. Delivers value on its own by replacing the manual lookup of "what is this tag" across systems.

**Acceptance Scenarios**:

1. **Given** the analyst knows an equipment tag, **When** they type the tag into search and select the matching asset, **Then** the app shows an overview page for that asset with its name, description, and tags.
2. **Given** a search term matches multiple assets, **When** results are shown, **Then** the analyst can distinguish results by name and description and pick the correct one.
3. **Given** several matching assets share the same display name, **When** results are shown, **Then** each result also shows its external ID and hierarchy context (root/parent, or space when neither exists) so the analyst can tell them apart without selecting each one.
4. **Given** a search term matches no asset, **When** results are shown, **Then** the app shows a clear empty state rather than an error.

---

### User Story 2 - View live time-series data for the asset (Priority: P2)

From the asset overview, the analyst opens the time series connected to the asset (e.g. discharge pressure, vibration) and reads a chart of recent values to judge current state versus normal behaviour.

**Why this priority**: Live sensor data is the single most common reason the analyst opens the historian today. Adding it in-app removes one of the biggest context switches, but it depends on the asset overview (P1) existing first.

**Independent Test**: On the overview page of an asset that has related time series, confirm the list of time series renders and selecting one shows a chart of its recent data points. Delivers value by replacing the standalone historian tool for a first look.

**Acceptance Scenarios**:

1. **Given** an asset with related time series, **When** the analyst opens the overview, **Then** the connected time series are listed with their names and units.
2. **Given** a listed time series, **When** the analyst selects it, **Then** a chart of recent data points renders with time on the x-axis, above the list and without the analyst scrolling.
3. **Given** an asset with no related time series, **When** the overview loads, **Then** the time series area shows an empty state.
4. **Given** an asset with more time series than fit on screen, **When** the analyst selects a series far down the list, **Then** the chart area stays in view and the list scrolls within its own bounds.

---

### User Story 3 - Review recent work orders / activities for the asset (Priority: P3)

From the asset overview, the analyst sees the recent work orders and maintenance activities linked to the asset — with their status and scheduled/actual times — so they can brief the maintenance team on what has been done and what is planned.

**Why this priority**: Work-order context is the third silo (SAP) the analyst has to check. It completes the 360 view, but the app already delivers value with identity + sensor data before this is added.

**Independent Test**: On the overview page of an asset with related activities, confirm the activities render with title, status, and dates, sorted most-recent first. Delivers value by replacing the SAP work-order lookup.

**Acceptance Scenarios**:

1. **Given** an asset with related activities, **When** the analyst opens the overview, **Then** recent activities are listed with name, description, and start/end (or scheduled) times.
2. **Given** the list of activities, **When** it renders, **Then** activities are ordered with the most recent first.
3. **Given** an asset with no related activities, **When** the overview loads, **Then** the activities area shows an empty state.

---

### User Story 4 - View and preview documents related to the asset (Priority: P4)

From the asset overview, the analyst sees the documents and files linked to the asset — P&ID diagrams, operating manuals, inspection certificates — and can open an inline preview without leaving the app. This replaces the current workflow of digging through SharePoint or a network drive to find the right document.

**Why this priority**: Documents are the third explicit silo called out in the App Brief ("dig through a messy SharePoint drive for the P&ID diagram"). P1–P3 replaced asset lookup, historian, and SAP; P4 completes the full brief by eliminating the document silo. It depends on the asset overview (P1) existing first.

**Independent Test**: On the overview page of an asset with related `CogniteFile` instances that have been uploaded to CDF, confirm the file list renders with name, MIME type, and category. Clicking "Preview" on a file opens an inline viewer that renders the document. Delivers value by replacing the SharePoint lookup.

**Acceptance Scenarios**:

1. **Given** an asset with related files, **When** the analyst opens the Documents tab, **Then** the files are listed with their name, MIME type, category, and upload status.
2. **Given** a file in the list with `isUploaded: true`, **When** the analyst selects "Preview", **Then** an inline viewer opens that renders the document (PDF, image, or Office format) without navigating away.
3. **Given** an asset with no related files, **When** the Documents tab loads, **Then** a clear empty state is shown.
4. **Given** the analyst reloads the page or opens a shared link after opening a file preview, **Then** the previously selected file is restored via host-synced state.

---

### Edge Cases

- What happens when an asset tag exists but has no related time series and no activities? → The overview still renders identity information, and each empty section shows a clear empty state.
- How does the system handle a time series that exists but has no data points in the selected window? → The chart area shows an empty/"no data in range" state rather than an error.
- How does the system behave when the analyst reloads the page or opens a shared link after selecting an asset? → The previously selected asset and view are restored (host-synced state).
- How does the system handle a search that returns a very large number of matches? → Results are limited/paginated and the analyst can refine the query.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST let the analyst search for an asset by name/tag and description and present matching `CogniteAsset` instances. Each result MUST show secondary metadata — external ID (when it differs from the name) and hierarchy context (root/parent, falling back to space) — so results sharing a display name are distinguishable.
- **FR-002**: System MUST render a single asset overview page showing the selected asset's name, description, tags, and hierarchy context (parent/root/path).
- **FR-003**: System MUST list the `CogniteTimeSeries` related to the selected asset, showing each series' name and unit.
- **FR-004**: Users MUST be able to select a related time series and view a chart of its recent data points. The chart MUST render above the time-series list in a fixed-height area that is reserved before any selection, so selecting a row updates the chart in place without shifting the layout or requiring a scroll.
- **FR-005**: System MUST list the `CogniteActivity` instances related to the selected asset, showing name, description, and start/end (or scheduled) times, most recent first.
- **FR-006**: System MUST show clear empty states for search-no-results, no related time series, no related activities, and no data points in the selected time range.
- **FR-007**: System MUST persist the selected asset, active Data tab (Time Series, Activities, or Documents), and optional time-series/file selection as host-synced state so a page reload or shared link restores the same view.
- **FR-008**: System MUST read all asset, time series, and activity data from the CDM data model in the `cdf_cdm` space (version `v1`) and MUST NOT write to it.
- **FR-009**: System MUST list the `CogniteFile` instances related to the selected asset, showing each file's name, MIME type, category, and upload status.
- **FR-010**: Users MUST be able to open an inline preview for any file with `isUploaded: true`; the preview MUST render PDF, image (JPEG/PNG/WebP/SVG), and Office document formats without navigating away from the app.
- **FR-011**: Files without uploaded content (`isUploaded: false`) MUST be listed but the "Preview" action MUST be disabled with a clear indication that the file has not been uploaded.
- **FR-012**: System MUST persist the selected file as host-synced state so a page reload or shared link restores the preview to the same file.

### Key Entities *(include if feature involves data)*

- **CogniteAsset**: The equipment the analyst investigates (e.g. a pump or compressor). Provides identity (name, description, tags) and hierarchy (parent, root, path). The anchor of the overview page.
- **CogniteTimeSeries**: Sensor/measurement series related to an asset via the `assets` relation. Provides name, unit, and the data points rendered in the chart.
- **CogniteActivity**: Work orders and maintenance activities related to an asset via the `assets` relation. Provides name, description, and scheduled/actual start and end times.
- **CogniteFile**: Documents (P&IDs, manuals, certificates) related to an asset via the `assets` direct-relation list. Provides name, MIME type, category, directory path, and upload status. Content is previewed in-app via the `CogniteFileViewer`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An analyst can go from typing an equipment tag to seeing the asset overview in under 10 seconds.
- **SC-002**: From a single asset overview page, an analyst can complete the full investigation loop — search asset → view a time-series chart → review related work orders — without opening any other application.
- **SC-003**: Investigation time for a flagged asset drops from the current 1–2 hours across 3–4 siloed systems to under 5 minutes in-app.
- **SC-004**: 90% of asset searches for a valid, existing tag resolve to the correct asset overview on the first attempt.
- **SC-005**: Sustained in-app search volume indicates the app has replaced the old multi-system lookup as the analyst's default starting point.

## Data Model

This feature reads from the Cognite Core Data Model (CDM). It is read-only and introduces no new spaces, containers, or views.

### Spaces

| Space | Purpose | Owner |
|-------|---------|-------|
| `cdf_cdm` | Source of asset, time series, and activity instances read by the app | Cognite (system-managed CDM) |

### Data Models Used

| Data Model | Space | Version | Role |
|------------|-------|---------|------|
| `CogniteCore` | `cdf_cdm` | `v1` | read |

### Views

#### CogniteAsset (Space: `cdf_cdm`, Version: `v1`)

- **Role**: read

**Properties used**:

| Property | Type | Description | Required by feature |
|----------|------|-------------|---------------------|
| `name` | text | Equipment name/tag shown in search results and overview header | yes |
| `description` | text | Asset description shown in results and overview | yes |
| `tags` | text[] | Tags shown on the overview | no |
| `parent` | direct (CogniteAsset) | Parent asset for hierarchy context | no |
| `root` | direct (CogniteAsset) | Root of the asset hierarchy | no |
| `path` | direct[] (CogniteAsset) | Ancestor path for breadcrumb/subtree context | no |

**Filters applied when querying**: filter/search by `name` and `description` against the analyst's query.

#### CogniteTimeSeries (Space: `cdf_cdm`, Version: `v1`)

- **Role**: read

**Properties used**:

| Property | Type | Description | Required by feature |
|----------|------|-------------|---------------------|
| `name` | text | Series name shown in the time-series list | yes |
| `description` | text | Series description | no |
| `unit` | direct (CogniteUnit) | Unit shown alongside the chart | no |
| `type` | enum (numeric/string/state) | Determines how data points are charted | no |
| `assets` | direct[] (CogniteAsset) | Relation used to find series for the selected asset | yes |

**Filters applied when querying**: filter where `assets` contains the selected asset. Data points are retrieved for a recent time window.

#### CogniteActivity (Space: `cdf_cdm`, Version: `v1`)

- **Role**: read

**Properties used**:

| Property | Type | Description | Required by feature |
|----------|------|-------------|---------------------|
| `name` | text | Work order / activity title | yes |
| `description` | text | Activity description | yes |
| `startTime` | timestamp | Actual start of the activity | yes |
| `endTime` | timestamp | Actual end of the activity | yes |
| `scheduledStartTime` | timestamp | Planned start, used when actual times are absent | no |
| `scheduledEndTime` | timestamp | Planned end, used when actual times are absent | no |
| `assets` | direct[] (CogniteAsset) | Relation used to find activities for the selected asset | yes |

**Filters applied when querying**: filter where `assets` contains the selected asset; order by `startTime`/`scheduledStartTime` descending.

#### CogniteFile (Space: `cdf_cdm`, Version: `v1`) *(added in P4)*

- **Role**: read

**Properties used**:

| Property | Type | Description | Required by feature |
|----------|------|-------------|---------------------|
| `name` | text | File name displayed in the documents list | yes |
| `description` | text | File description | no |
| `mimeType` | text | MIME type; used for type badge and to gate the Preview action | yes |
| `isUploaded` | boolean | Whether file content is available in CDF; gates the Preview action | yes |
| `uploadedTime` | timestamp | When the upload completed; shown in the list | no |
| `category` | direct (CogniteFileCategory) | Document category (P&ID, Manual, Certificate…); shown as a badge | no |
| `directory` | text | Source-system path, shown as secondary metadata | no |
| `assets` | direct[] (CogniteAsset) | Relation used to find files for the selected asset | yes |

**Filters applied when querying**: filter where `assets` contains the selected asset.

### Relationships / Edges

| From Type | Relation | To Type | Description |
|-----------|----------|---------|-------------|
| CogniteTimeSeries | `assets` | CogniteAsset | Time series measured for an asset; traversed from the selected asset to its series |
| CogniteActivity | `assets` | CogniteAsset | Work orders/activities performed on an asset; traversed from the selected asset to its activities |
| CogniteFile | `assets` | CogniteAsset | Documents linked to an asset; traversed from the selected asset to its files |

### Access Control

- **Read**: `cdf_cdm` space (CogniteCore views: `CogniteAsset`, `CogniteTimeSeries`, `CogniteActivity`, `CogniteFile`) and the corresponding time-series data points.
- **Write**: none — the feature is read-only.

## Assumptions

- Asset, time series, activity, and file data are already ingested and contextualized into the CDM (`cdf_cdm`, `v1`); this app does not ingest or transform data.
- "Work orders" in the brief are represented as `CogniteActivity` instances related to the asset via the `assets` relation.
- "Related documents / P&IDs" in the brief are represented as `CogniteFile` instances related to the asset via the `assets` relation.
- The analyst works on a desktop/laptop with a large monitor; mobile layout is out of scope for v1.
- Existing app authentication (`CogniteSdkProvider` via `@cognite/app-sdk/react`) provides the CDF client and project; no separate auth is built for this feature.
