import type { CogniteClient, DatapointsQuery, LatestDataBeforeRequest } from '@cognite/sdk';

import {
  MODEL,
  viewIdentity,
  viewPropertyPath,
  viewRef,
  viewSource,
  type ViewIdentity,
} from '../../../config/model';
import { globalCdfRetryExecutor, type RetryExecutor } from '../../../lib/cdf/CdfTaskRunner';

import type { CdmService } from './CdmService';
import type { CdmAsset, CdmTimeSeries, CdmActivity, CdmFile, DataPoint, NodeRef } from './types';

type RawNode = {
  space: string;
  externalId: string;
  properties?: Record<string, Record<string, Record<string, unknown>>>;
};

function prop(node: RawNode, view: ViewIdentity, field: string): unknown {
  const versionedKey = `${view.externalId}/${view.version}`;
  const direct = node.properties?.[view.space]?.[versionedKey]?.[field];
  if (direct !== undefined) return direct;

  const spaceProps = node.properties?.[view.space];
  if (!spaceProps) return undefined;
  for (const viewProps of Object.values(spaceProps)) {
    if (viewProps && typeof viewProps === 'object' && field in viewProps) {
      return viewProps[field];
    }
  }
  return undefined;
}

function toStr(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function toStrArr(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string');
  return [];
}

function toNodeRef(v: unknown): NodeRef | null {
  if (
    typeof v === 'object' &&
    v !== null &&
    'space' in v &&
    'externalId' in v &&
    typeof (v as Record<string, unknown>).space === 'string' &&
    typeof (v as Record<string, unknown>).externalId === 'string'
  ) {
    return { space: (v as { space: string }).space, externalId: (v as { externalId: string }).externalId };
  }
  return null;
}

function toNodeRefArr(v: unknown): NodeRef[] {
  if (!Array.isArray(v)) return [];
  return v.map(toNodeRef).filter((x): x is NodeRef => x !== null);
}

function nodeToAsset(node: RawNode): CdmAsset {
  const view = viewIdentity('asset');
  const properties = MODEL.properties.asset;
  return {
    space: node.space,
    externalId: node.externalId,
    name: toStr(prop(node, view, properties.name)),
    description: toStr(prop(node, view, properties.description)),
    tags: toStrArr(prop(node, view, properties.tags)),
    parent: toNodeRef(prop(node, view, properties.parent)),
    root: toNodeRef(prop(node, view, properties.root)),
    path: toNodeRefArr(prop(node, view, properties.path)),
  };
}

function nodeToTimeSeries(node: RawNode): CdmTimeSeries {
  const view = viewIdentity('timeSeries');
  const properties = MODEL.properties.timeSeries;
  const rawType = prop(node, view, properties.type);
  const type =
    rawType === 'numeric' || rawType === 'string' || rawType === 'state' ? rawType : null;
  const unitRaw = prop(node, view, properties.unit);
  const unit = toNodeRef(unitRaw)?.externalId ?? null;
  return {
    space: node.space,
    externalId: node.externalId,
    name: toStr(prop(node, view, properties.name)),
    description: toStr(prop(node, view, properties.description)),
    unit,
    type,
  };
}

function nodeToActivity(node: RawNode): CdmActivity {
  const view = viewIdentity('activity');
  const properties = MODEL.properties.activity;
  return {
    space: node.space,
    externalId: node.externalId,
    name: toStr(prop(node, view, properties.name)),
    description: toStr(prop(node, view, properties.description)),
    startTime: toStr(prop(node, view, properties.startTime)) || null,
    endTime: toStr(prop(node, view, properties.endTime)) || null,
    scheduledStartTime: toStr(prop(node, view, properties.scheduledStartTime)) || null,
    scheduledEndTime: toStr(prop(node, view, properties.scheduledEndTime)) || null,
  };
}

function toNullableStr(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null;
}

// instances.search only supports text/direct properties — not boolean or timestamp fields.
const FILE_SEARCH_PROPERTIES = [
  MODEL.properties.file.name,
  MODEL.properties.file.description,
  MODEL.properties.file.mimeType,
  MODEL.properties.file.directory,
] as const;

function nodeToFile(node: RawNode): CdmFile {
  const view = viewIdentity('file');
  const properties = MODEL.properties.file;
  const categoryRaw = prop(node, view, properties.category);
  const category = toNodeRef(categoryRaw)?.externalId ?? null;
  const uploadedTime = toNullableStr(prop(node, view, properties.uploadedTime));
  const isUploadedRaw = prop(node, view, properties.isUploaded);
  return {
    space: node.space,
    externalId: node.externalId,
    internalId: null,
    name: toStr(prop(node, view, properties.name)) || node.externalId,
    description: toNullableStr(prop(node, view, properties.description)),
    mimeType: toNullableStr(prop(node, view, properties.mimeType)),
    isUploaded: isUploadedRaw === true || isUploadedRaw === 'true' || uploadedTime !== null,
    uploadedTime,
    category,
    directory: toNullableStr(prop(node, view, properties.directory)),
  };
}

type FileUploadInfo = {
  id: number;
  uploaded?: boolean;
  uploadedTime?: Date;
  mimeType?: string | null;
  name?: string | null;
  instanceId?: { space: string; externalId: string };
};

function fileInstanceKey(space: string, externalId: string): string {
  return `${space}/${externalId}`;
}

function toUploadedTimeString(value: Date | string | null | undefined): string | null {
  if (value instanceof Date) return value.toISOString();
  return toNullableStr(value);
}

async function enrichFilesWithUploadStatus(
  client: CogniteClient,
  executor: RetryExecutor,
  files: CdmFile[],
): Promise<CdmFile[]> {
  if (files.length === 0) return files;

  let retrieved: FileUploadInfo[];
  try {
    retrieved = await executor.execute(() =>
      client.files.retrieve(
        files.map((file) => ({
          instanceId: { space: file.space, externalId: file.externalId },
        })),
        { ignoreUnknownIds: true },
      ),
    );
  } catch {
    return files;
  }

  const byInstance = new Map<string, FileUploadInfo>();
  for (const info of retrieved) {
    if (info.instanceId) {
      byInstance.set(fileInstanceKey(info.instanceId.space, info.instanceId.externalId), info);
    }
  }

  return files.map((file) => {
    const info = byInstance.get(fileInstanceKey(file.space, file.externalId));
    if (!info) {
      return { ...file, isUploaded: false, internalId: null };
    }

    const uploadedTime =
      file.uploadedTime ?? toUploadedTimeString(info.uploadedTime);

    return {
      ...file,
      internalId: info.id,
      name: file.name || info.name || file.externalId,
      mimeType: file.mimeType ?? info.mimeType ?? null,
      isUploaded: info.uploaded === true,
      uploadedTime,
    };
  });
}

type DatapointsItem = {
  id?: number;
  instanceId?: { space: string; externalId: string };
  externalId?: string;
};

function isMissingTimeSeriesError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { status?: number; message?: string };
  if (candidate.status === 400) return true;
  return typeof candidate.message === 'string' && candidate.message.includes('Time series not found');
}

function datapointExternalIdCandidates(externalId: string): string[] {
  const candidates = new Set([externalId]);
  const stripped = externalId.replace(/:(good|bad|uncertain|substitute)$/i, '');
  if (stripped !== externalId) candidates.add(stripped);
  return [...candidates];
}

function datapointItemKey(item: DatapointsItem): string {
  if (item.id !== undefined) return `id:${item.id}`;
  if (item.instanceId) return `instance:${item.instanceId.space}/${item.instanceId.externalId}`;
  if (item.externalId) return `external:${item.externalId}`;
  return JSON.stringify(item);
}

async function resolveDatapointItems(
  client: CogniteClient,
  ref: NodeRef,
  executor: RetryExecutor,
): Promise<DatapointsItem[]> {
  const items: DatapointsItem[] = [];
  const seen = new Set<string>();

  const add = (item: DatapointsItem): void => {
    const key = datapointItemKey(item);
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  add({ instanceId: { space: ref.space, externalId: ref.externalId } });
  for (const externalId of datapointExternalIdCandidates(ref.externalId)) {
    add({ externalId });
  }

  try {
    const lookups = datapointExternalIdCandidates(ref.externalId).map((externalId) => ({ externalId }));
    const classic = await executor.execute(() =>
      client.timeseries.retrieve(lookups, { ignoreUnknownIds: true }),
    );
    for (const ts of classic) {
      if (ts.id !== undefined) add({ id: ts.id });
      if (ts.externalId) add({ externalId: ts.externalId });
      if (ts.instanceId) add({ instanceId: ts.instanceId });
    }
  } catch (error) {
    if (!isMissingTimeSeriesError(error)) throw error;
  }

  return items;
}

function toNumericValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function mapDatapointResponse(response: { datapoints?: unknown[] } | undefined): DataPoint[] {
  if (!response?.datapoints) return [];
  const points: DataPoint[] = [];
  for (const dp of response.datapoints) {
    if (typeof dp !== 'object' || dp === null || !('timestamp' in dp)) continue;
    const raw = dp as { timestamp: Date | number; value?: unknown };
    const value = toNumericValue(raw.value);
    if (value === null) continue;
    const timestamp = raw.timestamp instanceof Date ? raw.timestamp.getTime() : Number(raw.timestamp);
    if (!Number.isFinite(timestamp)) continue;
    points.push({ timestamp, value });
  }
  return points;
}

async function retrieveDatapoints(
  client: CogniteClient,
  items: DatapointsItem[],
  start: string,
  end: string,
  limit: number,
  executor: RetryExecutor,
): Promise<DataPoint[]> {
  try {
    const response = await executor.execute(() =>
      client.datapoints.retrieve({ items: items as DatapointsQuery[], start, end, limit }),
    );
    return mapDatapointResponse(response[0]);
  } catch (error) {
    if (isMissingTimeSeriesError(error)) return [];
    throw error;
  }
}

const PAGE_SIZE = 100;
const MAX_ITEMS = 1000;
const TAG_SCAN_LIMIT = 200;

type ListParams = Parameters<CogniteClient['instances']['list']>[0];
type ListFilter = NonNullable<ListParams['filter']>;
type QuerySort = NonNullable<ListParams['sort']>;
type QueryableViewName = 'asset' | 'timeSeries' | 'activity' | 'file';

function viewSelectProperties(viewName: QueryableViewName): string[] {
  return Object.values(MODEL.properties[viewName]);
}

/**
 * Fetches related nodes via instances.query (Elasticsearch-backed reads).
 * Each page goes through `executor` for per-request concurrency and retry.
 */
async function fetchAllQueryNodes(
  client: CogniteClient,
  stepName: string,
  viewName: QueryableViewName,
  filter: ListFilter,
  executor: RetryExecutor,
  options?: { sort?: QuerySort },
): Promise<RawNode[]> {
  const collected: RawNode[] = [];
  let cursor: string | undefined;
  const properties = viewSelectProperties(viewName);

  do {
    const result = await executor.execute(() =>
      client.instances.query({
        with: {
          [stepName]: {
            nodes: {
              filter: {
                and: [{ hasData: [viewRef(viewName)] }, filter],
              },
            },
            limit: PAGE_SIZE,
          },
        },
        select: {
          [stepName]: {
            sources: [
              {
                source: viewRef(viewName),
                properties,
              },
            ],
            ...(options?.sort ? { sort: options.sort } : {}),
          },
        },
        cursors: cursor ? { [stepName]: cursor } : undefined,
      }),
    );
    collected.push(...((result.items[stepName] ?? []) as RawNode[]));
    cursor = result.nextCursor?.[stepName];
  } while (cursor && collected.length < MAX_ITEMS);

  return collected;
}

async function fetchQueryNodeByRef(
  client: CogniteClient,
  stepName: string,
  viewName: QueryableViewName,
  ref: NodeRef,
  executor: RetryExecutor,
): Promise<RawNode | null> {
  const properties = viewSelectProperties(viewName);
  const result = await executor.execute(() =>
    client.instances.query({
      with: {
        [stepName]: {
          nodes: {
            filter: {
              and: [
                { hasData: [viewRef(viewName)] },
                { equals: { property: ['node', 'space'], value: ref.space } },
                { equals: { property: ['node', 'externalId'], value: ref.externalId } },
              ],
            },
          },
          limit: 1,
        },
      },
      select: {
        [stepName]: {
          sources: [{ source: viewRef(viewName), properties }],
        },
      },
    }),
  );
  return (result.items[stepName]?.[0] as RawNode | undefined) ?? null;
}

function fileReferencesAsset(node: RawNode, ref: NodeRef): boolean {
  const view = viewIdentity('file');
  const linked = toNodeRefArr(prop(node, view, MODEL.properties.file.assets));
  return linked.some(
    (assetRef) =>
      assetRef.externalId === ref.externalId &&
      (assetRef.space === ref.space || assetRef.space.length === 0),
  );
}

async function fetchLinkedFilesViaList(
  client: CogniteClient,
  ref: NodeRef,
  executor: RetryExecutor,
  options?: { space?: string },
): Promise<RawNode[]> {
  const assetsPath = viewPropertyPath('file', MODEL.properties.file.assets);
  const collected: RawNode[] = [];
  let cursor: string | undefined;
  const andFilters: ListFilter[] = [{ hasData: [viewRef('file')] }];
  if (options?.space) {
    andFilters.push({ equals: { property: ['node', 'space'], value: options.space } });
  }
  andFilters.push({
    containsAny: {
      property: assetsPath,
      values: [ref],
    },
  });

  do {
    const result = await executor.execute(() =>
      client.instances.list({
        instanceType: 'node',
        sources: [viewSource('file')],
        filter: { and: andFilters },
        limit: PAGE_SIZE,
        ...(cursor ? { cursor } : {}),
      }),
    );
    collected.push(...((result.items ?? []) as RawNode[]));
    cursor = result.nextCursor;
  } while (cursor && collected.length < MAX_ITEMS);

  return collected;
}

async function fetchLinkedFilesViaSearch(
  client: CogniteClient,
  ref: NodeRef,
  executor: RetryExecutor,
): Promise<RawNode[]> {
  const assetsPath = viewPropertyPath('file', MODEL.properties.file.assets);
  const result = await executor.execute(() =>
    client.instances.search({
      view: viewRef('file'),
      query: ref.externalId,
      filter: {
        containsAny: {
          property: assetsPath,
          values: [ref],
        },
      },
      properties: [...FILE_SEARCH_PROPERTIES],
      limit: MAX_ITEMS,
    }),
  );
  return (result.items ?? []) as RawNode[];
}

async function fetchFilesInSpaceReferencingAsset(
  client: CogniteClient,
  ref: NodeRef,
  executor: RetryExecutor,
): Promise<RawNode[]> {
  const collected: RawNode[] = [];
  let cursor: string | undefined;

  do {
    const result = await executor.execute(() =>
      client.instances.list({
        instanceType: 'node',
        sources: [viewSource('file')],
        filter: {
          and: [
            { hasData: [viewRef('file')] },
            { equals: { property: ['node', 'space'], value: ref.space } },
          ],
        },
        limit: PAGE_SIZE,
        ...(cursor ? { cursor } : {}),
      }),
    );
    collected.push(
      ...((result.items ?? []) as RawNode[]).filter((node) => fileReferencesAsset(node, ref)),
    );
    cursor = result.nextCursor;
  } while (cursor && collected.length < MAX_ITEMS);

  return collected;
}

function caseVariants(value: string): string[] {
  const variants = new Set([value]);
  variants.add(value.toUpperCase());
  variants.add(value.toLowerCase());
  return [...variants];
}

function buildAssetLookupFilter(query: string): ListFilter {
  const namePath = viewPropertyPath('asset', MODEL.properties.asset.name);
  const orClauses: ListFilter[] = [
    { equals: { property: ['node', 'externalId'], value: query } },
  ];

  for (const variant of caseVariants(query)) {
    orClauses.push({ prefix: { property: namePath, value: variant } });
    orClauses.push({ prefix: { property: ['node', 'externalId'], value: variant } });
  }

  return { or: orClauses };
}

function assetIdentityTerms(asset: CdmAsset): string[] {
  const terms = new Set<string>();
  const externalId = asset.externalId.trim();
  const name = asset.name.trim();
  if (externalId) terms.add(externalId);
  if (name) terms.add(name);
  return [...terms];
}

function buildTimeSeriesLookupFilter(identifiers: string[]): ListFilter {
  const namePath = viewPropertyPath('timeSeries', MODEL.properties.timeSeries.name);
  const orClauses: ListFilter[] = [];

  for (const id of identifiers) {
    orClauses.push({ equals: { property: ['node', 'externalId'], value: id } });
    for (const variant of caseVariants(id)) {
      orClauses.push({ prefix: { property: namePath, value: variant } });
      orClauses.push({ prefix: { property: ['node', 'externalId'], value: variant } });
    }
  }

  return { or: orClauses };
}

function matchesTimeSeriesAssetIdentity(ts: CdmTimeSeries, asset: CdmAsset): boolean {
  const terms = assetIdentityTerms(asset).map((term) => term.toLowerCase());
  const fields = [ts.externalId, ts.name].map((value) => value.toLowerCase());
  return terms.some((term) =>
    fields.some((field) => field === term || field.startsWith(`${term}:`) || field.includes(term)),
  );
}

function mergeTimeSeriesMatches(nodes: RawNode[], asset: CdmAsset, seen: Set<string>): CdmTimeSeries[] {
  const matched: CdmTimeSeries[] = [];
  for (const node of nodes) {
    const ts = nodeToTimeSeries(node);
    const key = `${ts.space}/${ts.externalId}`;
    if (seen.has(key) || !matchesTimeSeriesAssetIdentity(ts, asset)) continue;
    seen.add(key);
    matched.push(ts);
  }
  return matched;
}

function buildFileLookupFilter(identifiers: string[]): ListFilter {
  const namePath = viewPropertyPath('file', MODEL.properties.file.name);
  const directoryPath = viewPropertyPath('file', MODEL.properties.file.directory);
  const orClauses: ListFilter[] = [];

  for (const id of identifiers) {
    orClauses.push({ equals: { property: ['node', 'externalId'], value: id } });
    for (const variant of caseVariants(id)) {
      orClauses.push({ prefix: { property: namePath, value: variant } });
      orClauses.push({ prefix: { property: ['node', 'externalId'], value: variant } });
      orClauses.push({ prefix: { property: directoryPath, value: variant } });
    }
  }

  return { or: orClauses };
}

function matchesFileAssetIdentity(file: CdmFile, asset: CdmAsset): boolean {
  const terms = assetIdentityTerms(asset).map((term) => term.toLowerCase());
  const fields = [file.externalId, file.name, file.directory ?? ''].map((value) => value.toLowerCase());
  return terms.some((term) => fields.some((field) => field.includes(term)));
}

function mergeFileMatches(nodes: RawNode[], asset: CdmAsset, seen: Set<string>): CdmFile[] {
  const matched: CdmFile[] = [];
  for (const node of nodes) {
    const file = nodeToFile(node);
    const key = `${file.space}/${file.externalId}`;
    if (seen.has(key) || !matchesFileAssetIdentity(file, asset)) continue;
    seen.add(key);
    matched.push(file);
  }
  return matched;
}

function matchesAssetQuery(asset: CdmAsset, query: string): boolean {
  const lower = query.toLowerCase();
  return (
    asset.name.toLowerCase().includes(lower) ||
    asset.externalId.toLowerCase().includes(lower) ||
    asset.description.toLowerCase().includes(lower) ||
    asset.tags.some((tag) => tag.toLowerCase().includes(lower))
  );
}

export class CdmApiService implements CdmService {
  private readonly executor: RetryExecutor;

  constructor(
    private readonly client: CogniteClient,
    executor: RetryExecutor = globalCdfRetryExecutor,
  ) {
    this.executor = executor;
  }

  async searchAssets(query: string, limit = 25): Promise<CdmAsset[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const result = await this.executor.execute(() =>
      this.client.instances.search({
        view: viewRef('asset'),
        query: trimmed,
        properties: [MODEL.properties.asset.name, MODEL.properties.asset.description],
        limit,
      }),
    );
    let assets = result.items.map((node) => nodeToAsset(node as RawNode));
    if (assets.length > 0) return assets;

    const listResult = await this.executor.execute(() =>
      this.client.instances.list({
        instanceType: 'node',
        sources: [viewSource('asset')],
        filter: buildAssetLookupFilter(trimmed),
        limit,
      }),
    );
    assets = listResult.items.map((node) => nodeToAsset(node as RawNode));
    if (assets.length > 0) return assets;

    const scanResult = await this.executor.execute(() =>
      this.client.instances.list({
        instanceType: 'node',
        sources: [viewSource('asset')],
        limit: TAG_SCAN_LIMIT,
      }),
    );
    return scanResult.items
      .map((node) => nodeToAsset(node as RawNode))
      .filter((asset) => matchesAssetQuery(asset, trimmed))
      .slice(0, limit);
  }

  async getAsset(ref: NodeRef): Promise<CdmAsset | null> {
    const node = await fetchQueryNodeByRef(this.client, 'asset', 'asset', ref, this.executor);
    if (!node) return null;
    return nodeToAsset(node);
  }

  async listTimeSeriesForAsset(ref: NodeRef): Promise<CdmTimeSeries[]> {
    const assetRef = { space: ref.space, externalId: ref.externalId };
    const linked = await fetchAllQueryNodes(
      this.client,
      'timeSeries',
      'timeSeries',
      {
        containsAny: {
          property: viewPropertyPath('timeSeries', MODEL.properties.timeSeries.assets),
          values: [assetRef],
        },
      },
      this.executor,
    );
    if (linked.length > 0) return linked.map(nodeToTimeSeries);

    const asset = await this.getAsset(ref);
    if (!asset) return [];

    const terms = assetIdentityTerms(asset);
    if (terms.length === 0) return [];

    const seen = new Set<string>();
    let results: CdmTimeSeries[] = [];

    for (const term of terms) {
      const searchResult = await this.executor.execute(() =>
        this.client.instances.search({
          view: viewRef('timeSeries'),
          query: term,
          properties: [MODEL.properties.timeSeries.name, MODEL.properties.timeSeries.description],
          limit: 100,
        }),
      );
      results = [...results, ...mergeTimeSeriesMatches(searchResult.items as RawNode[], asset, seen)];
      if (results.length > 0) return results;
    }

    const listResult = await this.executor.execute(() =>
      this.client.instances.list({
        instanceType: 'node',
        sources: [viewSource('timeSeries')],
        filter: buildTimeSeriesLookupFilter(terms),
        limit: 100,
      }),
    );
    return mergeTimeSeriesMatches(listResult.items as RawNode[], asset, seen);
  }

  async getDatapoints(ref: NodeRef, startTime: string, endTime: string, limit = 1000): Promise<DataPoint[]> {
    const items = await resolveDatapointItems(this.client, ref, this.executor);
    const windows = startTime === '365d-ago' ? [startTime] : [startTime, '365d-ago'];

    for (const window of windows) {
      for (const item of items) {
        const points = await retrieveDatapoints(
          this.client,
          [item],
          window,
          endTime,
          limit,
          this.executor,
        );
        if (points.length > 0) return points;
      }
    }

    for (const item of items) {
      try {
        const latest = await this.executor.execute(() =>
          this.client.datapoints.retrieveLatest(
            [{ ...item, before: endTime } as LatestDataBeforeRequest],
            { ignoreUnknownIds: true },
          ),
        );
        const points = mapDatapointResponse(latest[0]);
        if (points.length > 0) return points;
      } catch (error) {
        if (!isMissingTimeSeriesError(error)) throw error;
      }
    }

    return [];
  }

  async listActivitiesForAsset(ref: NodeRef): Promise<CdmActivity[]> {
    const assetRef = { space: ref.space, externalId: ref.externalId };
    const nodes = await fetchAllQueryNodes(
      this.client,
      'activities',
      'activity',
      {
        containsAny: {
          property: viewPropertyPath('activity', MODEL.properties.activity.assets),
          values: [assetRef],
        },
      },
      this.executor,
      {
        sort: [{
          property: viewPropertyPath('activity', MODEL.properties.activity.startTime),
          direction: 'descending',
          nullsFirst: false,
        }],
      },
    );
    return nodes.map(nodeToActivity);
  }

  async listFilesForAsset(ref: NodeRef): Promise<CdmFile[]> {
    const linkedStrategies = [
      () => fetchLinkedFilesViaList(this.client, ref, this.executor, { space: ref.space }),
      () => fetchLinkedFilesViaList(this.client, ref, this.executor),
      () => fetchLinkedFilesViaSearch(this.client, ref, this.executor),
      () => fetchFilesInSpaceReferencingAsset(this.client, ref, this.executor),
    ];

    for (const loadLinked of linkedStrategies) {
      const linked = await loadLinked();
      if (linked.length > 0) {
        return enrichFilesWithUploadStatus(this.client, this.executor, linked.map(nodeToFile));
      }
    }

    const asset = await this.getAsset(ref);
    if (!asset) return [];

    const terms = assetIdentityTerms(asset);
    if (terms.length === 0) return [];

    const seen = new Set<string>();
    let results: CdmFile[] = [];

    for (const term of terms) {
      const searchResult = await this.executor.execute(() =>
        this.client.instances.search({
          view: viewRef('file'),
          query: term,
          properties: [...FILE_SEARCH_PROPERTIES],
          limit: 100,
        }),
      );
      results = [...results, ...mergeFileMatches(searchResult.items as RawNode[], asset, seen)];
      if (results.length > 0) {
        return enrichFilesWithUploadStatus(this.client, this.executor, results);
      }
    }

    const listResult = await this.executor.execute(() =>
      this.client.instances.list({
        instanceType: 'node',
        sources: [viewSource('file')],
        filter: buildFileLookupFilter(terms),
        limit: 100,
      }),
    );
    return enrichFilesWithUploadStatus(
      this.client,
      this.executor,
      mergeFileMatches(listResult.items as RawNode[], asset, seen),
    );
  }
}
