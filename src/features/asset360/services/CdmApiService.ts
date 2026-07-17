import type { CogniteClient } from '@cognite/sdk';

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
  return node.properties?.[view.space]?.[`${view.externalId}/${view.version}`]?.[field];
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

function nodeToFile(node: RawNode): CdmFile {
  const view = viewIdentity('file');
  const properties = MODEL.properties.file;
  const categoryRaw = prop(node, view, properties.category);
  const category = toNodeRef(categoryRaw)?.externalId ?? null;
  const isUploaded = prop(node, view, properties.isUploaded);
  return {
    space: node.space,
    externalId: node.externalId,
    internalId: null,
    name: toStr(prop(node, view, properties.name)) || node.externalId,
    description: toNullableStr(prop(node, view, properties.description)),
    mimeType: toNullableStr(prop(node, view, properties.mimeType)),
    isUploaded: isUploaded === true,
    uploadedTime: toNullableStr(prop(node, view, properties.uploadedTime)),
    category,
    directory: toNullableStr(prop(node, view, properties.directory)),
  };
}

const PAGE_SIZE = 100;
const MAX_ITEMS = 1000;
const TAG_SCAN_LIMIT = 200;

type ListParams = Parameters<CogniteClient['instances']['list']>[0];
type ListFilter = NonNullable<ListParams['filter']>;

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

  return {
    and: [{ hasData: [viewRef('asset')] }, { or: orClauses }],
  };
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

/**
 * Fetches all nodes across pagination pages.
 * Each individual page request goes through `executor` so that concurrency
 * control and retry are applied per-request rather than per-loop.
 * This avoids nested runner deadlocks that would arise from wrapping the
 * whole loop in a single executor slot.
 */
async function fetchAllNodes(
  client: CogniteClient,
  baseParams: Omit<ListParams, 'cursor' | 'limit'>,
  executor: RetryExecutor,
): Promise<RawNode[]> {
  const collected: RawNode[] = [];
  let cursor: string | undefined;

  do {
    const result = await executor.execute(() =>
      client.instances.list({
        ...baseParams,
        limit: PAGE_SIZE,
        cursor,
      }),
    );
    collected.push(...(result.items as RawNode[]));
    cursor = result.nextCursor;
  } while (cursor && collected.length < MAX_ITEMS);

  return collected;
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
        filter: {
          hasData: [viewRef('asset')],
        },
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
        filter: { hasData: [viewRef('asset')] },
        limit: TAG_SCAN_LIMIT,
      }),
    );
    return scanResult.items
      .map((node) => nodeToAsset(node as RawNode))
      .filter((asset) => matchesAssetQuery(asset, trimmed))
      .slice(0, limit);
  }

  async getAsset(ref: NodeRef): Promise<CdmAsset | null> {
    const result = await this.executor.execute(() =>
      this.client.instances.retrieve({
        items: [{ instanceType: 'node', externalId: ref.externalId, space: ref.space }],
        sources: [viewSource('asset')],
      }),
    );
    const node = result.items[0];
    if (!node) return null;
    return nodeToAsset(node as RawNode);
  }

  async listTimeSeriesForAsset(ref: NodeRef): Promise<CdmTimeSeries[]> {
    const assetRef = { space: ref.space, externalId: ref.externalId };
    const nodes = await fetchAllNodes(
      this.client,
      {
        instanceType: 'node',
        sources: [viewSource('timeSeries')],
        filter: {
          and: [
            { hasData: [viewRef('timeSeries')] },
            {
              containsAny: {
                property: viewPropertyPath('timeSeries', MODEL.properties.timeSeries.assets),
                values: [assetRef],
              },
            },
          ],
        },
      },
      this.executor,
    );
    return nodes.map(nodeToTimeSeries);
  }

  async getDatapoints(ref: NodeRef, startTime: string, endTime: string, limit = 1000): Promise<DataPoint[]> {
    const response = await this.executor.execute(() =>
      this.client.datapoints.retrieve({
        items: [{ instanceId: { space: ref.space, externalId: ref.externalId } }],
        start: startTime,
        end: endTime,
        limit,
      }),
    );
    const ts = response[0];
    if (!ts?.datapoints) return [];
    return ts.datapoints
      .filter((dp): dp is { timestamp: Date; value: number } => 'value' in dp && dp.value !== undefined && typeof dp.value === 'number')
      .map((dp) => ({ timestamp: dp.timestamp instanceof Date ? dp.timestamp.getTime() : Number(dp.timestamp), value: dp.value }));
  }

  async listActivitiesForAsset(ref: NodeRef): Promise<CdmActivity[]> {
    const assetRef = { space: ref.space, externalId: ref.externalId };
    const nodes = await fetchAllNodes(
      this.client,
      {
        instanceType: 'node',
        sources: [viewSource('activity')],
        filter: {
          and: [
            { hasData: [viewRef('activity')] },
            {
              containsAny: {
                property: viewPropertyPath('activity', MODEL.properties.activity.assets),
                values: [assetRef],
              },
            },
          ],
        },
        sort: [{
          property: viewPropertyPath('activity', MODEL.properties.activity.startTime),
          direction: 'descending',
          nullsFirst: false,
        }],
      },
      this.executor,
    );
    return nodes.map(nodeToActivity);
  }

  async listFilesForAsset(ref: NodeRef): Promise<CdmFile[]> {
    const assetRef = { space: ref.space, externalId: ref.externalId };
    const nodes = await fetchAllNodes(
      this.client,
      {
        instanceType: 'node',
        sources: [viewSource('file')],
        filter: {
          and: [
            { hasData: [viewRef('file')] },
            {
              containsAny: {
                property: viewPropertyPath('file', MODEL.properties.file.assets),
                values: [assetRef],
              },
            },
          ],
        },
      },
      this.executor,
    );
    return nodes.map(nodeToFile);
  }
}
