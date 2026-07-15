import type { CogniteClient } from '@cognite/sdk';

import { globalCdfRetryExecutor, type RetryExecutor } from '../../../shared/cdf/CdfTaskRunner';

import type { CdmService } from './CdmService';
import type { CdmAsset, CdmTimeSeries, CdmActivity, CdmFile, DataPoint, NodeRef } from './types';

const ASSET_VIEW = { space: 'cdf_cdm', externalId: 'CogniteAsset', version: 'v1', type: 'view' as const };
const TS_VIEW = { space: 'cdf_cdm', externalId: 'CogniteTimeSeries', version: 'v1', type: 'view' as const };
const ACTIVITY_VIEW = { space: 'cdf_cdm', externalId: 'CogniteActivity', version: 'v1', type: 'view' as const };
const FILE_VIEW = { space: 'cdf_cdm', externalId: 'CogniteFile', version: 'v1', type: 'view' as const };

type RawNode = {
  space: string;
  externalId: string;
  properties?: Record<string, Record<string, Record<string, unknown>>>;
};

function prop(node: RawNode, view: { space: string; externalId: string; version: string }, field: string): unknown {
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
  return {
    space: node.space,
    externalId: node.externalId,
    name: toStr(prop(node, ASSET_VIEW, 'name')),
    description: toStr(prop(node, ASSET_VIEW, 'description')),
    tags: toStrArr(prop(node, ASSET_VIEW, 'tags')),
    parent: toNodeRef(prop(node, ASSET_VIEW, 'parent')),
    root: toNodeRef(prop(node, ASSET_VIEW, 'root')),
    path: toNodeRefArr(prop(node, ASSET_VIEW, 'path')),
  };
}

function nodeToTimeSeries(node: RawNode): CdmTimeSeries {
  const rawType = prop(node, TS_VIEW, 'type');
  const type =
    rawType === 'numeric' || rawType === 'string' || rawType === 'state' ? rawType : null;
  const unitRaw = prop(node, TS_VIEW, 'unit');
  const unit = toNodeRef(unitRaw)?.externalId ?? null;
  return {
    space: node.space,
    externalId: node.externalId,
    name: toStr(prop(node, TS_VIEW, 'name')),
    description: toStr(prop(node, TS_VIEW, 'description')),
    unit,
    type,
  };
}

function nodeToActivity(node: RawNode): CdmActivity {
  return {
    space: node.space,
    externalId: node.externalId,
    name: toStr(prop(node, ACTIVITY_VIEW, 'name')),
    description: toStr(prop(node, ACTIVITY_VIEW, 'description')),
    startTime: toStr(prop(node, ACTIVITY_VIEW, 'startTime')) || null,
    endTime: toStr(prop(node, ACTIVITY_VIEW, 'endTime')) || null,
    scheduledStartTime: toStr(prop(node, ACTIVITY_VIEW, 'scheduledStartTime')) || null,
    scheduledEndTime: toStr(prop(node, ACTIVITY_VIEW, 'scheduledEndTime')) || null,
  };
}

function toNullableStr(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null;
}

function nodeToFile(node: RawNode): CdmFile {
  const categoryRaw = prop(node, FILE_VIEW, 'category');
  const category = toNodeRef(categoryRaw)?.externalId ?? null;
  const isUploaded = prop(node, FILE_VIEW, 'isUploaded');
  return {
    space: node.space,
    externalId: node.externalId,
    internalId: null,
    name: toStr(prop(node, FILE_VIEW, 'name')) || node.externalId,
    description: toNullableStr(prop(node, FILE_VIEW, 'description')),
    mimeType: toNullableStr(prop(node, FILE_VIEW, 'mimeType')),
    isUploaded: isUploaded === true,
    uploadedTime: toNullableStr(prop(node, FILE_VIEW, 'uploadedTime')),
    category,
    directory: toNullableStr(prop(node, FILE_VIEW, 'directory')),
  };
}

const PAGE_SIZE = 100;
const MAX_ITEMS = 1000;

type ListParams = Parameters<CogniteClient['instances']['list']>[0];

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
    const result = await this.executor.execute(() =>
      this.client.instances.search({
        view: ASSET_VIEW,
        query,
        properties: ['name', 'description'],
        filter: {
          hasData: [{ type: 'view', space: 'cdf_cdm', externalId: 'CogniteAsset', version: 'v1' }],
        },
        limit,
      }),
    );
    return result.items.map((node) => nodeToAsset(node as RawNode));
  }

  async getAsset(ref: NodeRef): Promise<CdmAsset | null> {
    const result = await this.executor.execute(() =>
      this.client.instances.retrieve({
        items: [{ instanceType: 'node', externalId: ref.externalId, space: ref.space }],
        sources: [{ source: ASSET_VIEW }],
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
        sources: [{ source: TS_VIEW }],
        filter: {
          and: [
            { hasData: [{ type: 'view', space: 'cdf_cdm', externalId: 'CogniteTimeSeries', version: 'v1' }] },
            { containsAny: { property: ['cdf_cdm', 'CogniteTimeSeries/v1', 'assets'], values: [assetRef] } },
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
        sources: [{ source: ACTIVITY_VIEW }],
        filter: {
          and: [
            { hasData: [{ type: 'view', space: 'cdf_cdm', externalId: 'CogniteActivity', version: 'v1' }] },
            { containsAny: { property: ['cdf_cdm', 'CogniteActivity/v1', 'assets'], values: [assetRef] } },
          ],
        },
        sort: [{ property: ['cdf_cdm', 'CogniteActivity/v1', 'startTime'], direction: 'descending', nullsFirst: false }],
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
        sources: [{ source: FILE_VIEW }],
        filter: {
          and: [
            { hasData: [{ type: 'view', space: 'cdf_cdm', externalId: 'CogniteFile', version: 'v1' }] },
            { containsAny: { property: ['cdf_cdm', 'CogniteFile/v1', 'assets'], values: [assetRef] } },
          ],
        },
      },
      this.executor,
    );
    return nodes.map(nodeToFile);
  }
}
