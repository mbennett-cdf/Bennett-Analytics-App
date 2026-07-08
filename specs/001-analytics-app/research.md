# Research: Asset 360

**Feature**: [spec.md](spec.md) | **Date**: 2026-07-07

## CDM Data Access Patterns

Source: `cognite-data-fetching` skill (`references/javascript.md`) + `DataModel.graphql`.

### Instance search (asset search box)

Uses `client.instances.search()` with `view = CogniteAsset/v1`, `properties: ['name', 'description']`, and a `hasData` filter. Returns all view properties (no property selection with search).

### Instance query (time series / activities for an asset)

Uses `client.instances.list()` with `filter.containsAny` on the `assets` direct-relation property to find nodes related to the selected asset:

```typescript
filter: {
  and: [
    { hasData: [{ type: 'view', space: 'cdf_cdm', externalId: 'CogniteTimeSeries', version: 'v1' }] },
    { containsAny: { property: ['cdf_cdm', 'CogniteTimeSeries/v1', 'assets'], values: [assetRef] } },
  ],
}
```

Activities are additionally sorted server-side by `startTime` descending.

### Time-series datapoints (bridge pattern)

CDM `CogniteTimeSeries` nodes carry metadata only. Data points are fetched via the classic TS API using the node's `instanceId`:

```typescript
client.datapoints.retrieve({
  items: [{ instanceId: { space, externalId } }],
  start: '7d-ago', end: 'now', limit: 1000,
});
```

### Note on `containsAny` filter

`containsAny` is the DMS filter for checking whether a list-of-direct-relations contains a given node reference. This was used based on the data-fetching skill reference. Verify against the live `publicdatacdm` project if results are empty — an alternative is graph traversal via `client.instances.query()` with edge traversal.

## Charting

`@cognite/aura` ships chart color tokens (`--chart-fjord-color-1`, `--chart-gridlines`) but no drop-in chart component. `recharts` was chosen for the line chart; series color and gridlines use Aura CSS variables so the chart respects the Fusion theme.
