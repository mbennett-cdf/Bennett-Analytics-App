import type { CogniteClient, FileInfo } from '@cognite/sdk';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import {
  createRetryExecutor,
  PASSTHROUGH_EXECUTOR,
  type RetryExecutor,
} from '../../../lib/cdf/CdfTaskRunner';

import { CdmApiService } from './CdmApiService';
import type { CdmAsset, CdmTimeSeries, CdmActivity, CdmFile } from './types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeClient(): CogniteClient {
  return {
    instances: {
      search: vi.fn(),
      list: vi.fn(),
      query: vi.fn(),
      retrieve: vi.fn(),
    },
    datapoints: {
      retrieve: vi.fn(),
      retrieveLatest: vi.fn(),
    },
    timeseries: {
      retrieve: vi.fn().mockResolvedValue([]),
    },
    files: {
      retrieve: vi.fn().mockResolvedValue([]),
    },
  } as unknown as CogniteClient;
}

/**
 * A retry executor with deterministic deps for asserting retry behavior.
 * Uses a passthrough runner so no concurrency queuing is involved in these tests.
 */
function makeTestRetryExecutor(
  sleepFn: (ms: number) => Promise<void> = vi.fn().mockResolvedValue(undefined),
): RetryExecutor {
  return createRetryExecutor({
    runner: { run: <T>(fn: () => Promise<T>) => fn() },
    policyDeps: {
      now: () => 0,
      random: () => 0.5,
      sleep: sleepFn,
    },
  });
}

function makeError(status: number): Error & { status: number } {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

function makeFileNode(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    instanceType: 'node' as const,
    version: 1,
    createdTime: 0,
    lastUpdatedTime: 0,
    space: 'my_space',
    externalId: 'FILE-001',
    properties: {
      cdf_cdm: {
        'CogniteFile/v1': {
          name: 'P&ID Diagram',
          description: 'Main process flow diagram',
          mimeType: 'application/pdf',
          isUploaded: true,
          uploadedTime: '2026-05-01T10:00:00Z',
          category: { space: 'cdf_cdm', externalId: 'piping-diagram' },
          directory: '/engineering/pid',
          assets: [{ space: 'my_space', externalId: 'PUMP-101' }],
          ...overrides,
        },
      },
    },
  };
}

function makeFileInfo(overrides: Partial<FileInfo> & Pick<FileInfo, 'id'>): FileInfo {
  return {
    name: 'P&ID Diagram',
    createdTime: new Date(0),
    lastUpdatedTime: new Date(0),
    uploaded: false,
    ...overrides,
  };
}

function makeAssetNode(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    instanceType: 'node' as const,
    version: 1,
    createdTime: 0,
    lastUpdatedTime: 0,
    space: 'my_space',
    externalId: 'PUMP-101',
    properties: {
      cdf_cdm: {
        'CogniteAsset/v1': {
          name: 'PUMP-101',
          description: 'Main pump',
          tags: ['pump', 'primary'],
          parent: { space: 'my_space', externalId: 'AREA-01' },
          root: { space: 'my_space', externalId: 'ROOT' },
          path: [{ space: 'my_space', externalId: 'ROOT' }, { space: 'my_space', externalId: 'AREA-01' }],
          ...overrides,
        },
      },
    },
  };
}

function makeTsNode(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    instanceType: 'node' as const,
    version: 1,
    createdTime: 0,
    lastUpdatedTime: 0,
    space: 'my_space',
    externalId: 'TS-001',
    properties: {
      cdf_cdm: {
        'CogniteTimeSeries/v1': {
          name: 'Discharge Pressure',
          description: 'Outlet pressure sensor',
          type: 'numeric',
          unit: { space: 'cdf_cdm', externalId: 'bar' },
          assets: [{ space: 'my_space', externalId: 'PUMP-101' }],
          ...overrides,
        },
      },
    },
  };
}

function makeActivityNode(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    instanceType: 'node' as const,
    version: 1,
    createdTime: 0,
    lastUpdatedTime: 0,
    space: 'my_space',
    externalId: 'WO-001',
    properties: {
      cdf_cdm: {
        'CogniteActivity/v1': {
          name: 'Bearing replacement',
          description: 'Replace main bearing',
          startTime: '2026-06-01T08:00:00Z',
          endTime: '2026-06-01T12:00:00Z',
          scheduledStartTime: '2026-06-01T07:00:00Z',
          scheduledEndTime: '2026-06-01T13:00:00Z',
          assets: [{ space: 'my_space', externalId: 'PUMP-101' }],
          ...overrides,
        },
      },
    },
  };
}

function mockQueryPage(stepName: string, items: unknown[], nextCursor?: string) {
  return {
    items: { [stepName]: items },
    nextCursor: nextCursor ? { [stepName]: nextCursor } : undefined,
  } as never;
}

// ---------------------------------------------------------------------------
// Suite — passes PASSTHROUGH_EXECUTOR so tests are deterministic
// ---------------------------------------------------------------------------

describe(CdmApiService.name, () => {
  let client: CogniteClient;
  let service: CdmApiService;

  beforeEach(() => {
    client = makeClient();
    service = new CdmApiService(client, PASSTHROUGH_EXECUTOR);
    vi.clearAllMocks();
  });

  describe('searchAssets', () => {
    it('sends search to the CogniteAsset view with the correct query', async () => {
      vi.mocked(client.instances.search).mockResolvedValue({ items: [makeAssetNode()] });

      await service.searchAssets('pump');

      expect(client.instances.search).toHaveBeenCalledWith(
        expect.objectContaining({
          view: expect.objectContaining({ externalId: 'CogniteAsset', space: 'cdf_cdm', version: 'v1' }),
          query: 'pump',
          properties: ['name', 'description'],
        })
      );
    });

    it('falls back to structured list filters when search returns no items', async () => {
      vi.mocked(client.instances.search).mockResolvedValue({ items: [] });
      vi.mocked(client.instances.list).mockResolvedValue({ items: [makeAssetNode()] });

      const results = await service.searchAssets('PUMP');

      expect(client.instances.list).toHaveBeenCalledWith(
        expect.objectContaining({
          instanceType: 'node',
          sources: [expect.objectContaining({ source: expect.objectContaining({ externalId: 'CogniteAsset' }) })],
          filter: expect.objectContaining({
            or: expect.arrayContaining([
              { equals: { property: ['node', 'externalId'], value: 'PUMP' } },
              { prefix: { property: ['cdf_cdm', 'CogniteAsset/v1', 'name'], value: 'PUMP' } },
            ]),
          }),
        })
      );
      expect(results).toHaveLength(1);
      expect(results[0]?.externalId).toBe('PUMP-101');
    });

    it('scans a bounded page and matches tags when search and filters return no items', async () => {
      vi.mocked(client.instances.search).mockResolvedValue({ items: [] });
      vi.mocked(client.instances.list)
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({
          items: [
            makeAssetNode({
              name: 'Feed pump',
              description: 'Primary feed',
              tags: ['rotating'],
            }),
          ],
        });

      const results = await service.searchAssets('rotating');

      expect(client.instances.list).toHaveBeenCalledTimes(2);
      expect(results).toHaveLength(1);
      expect(results[0]?.tags).toContain('rotating');
    });

    it('does not call list when search returns items', async () => {
      vi.mocked(client.instances.search).mockResolvedValue({ items: [makeAssetNode()] });

      await service.searchAssets('pump');

      expect(client.instances.list).not.toHaveBeenCalled();
    });

    it('parses asset properties from the response', async () => {
      vi.mocked(client.instances.search).mockResolvedValue({ items: [makeAssetNode()] });

      const results = await service.searchAssets('pump');

      const expected: CdmAsset = {
        space: 'my_space',
        externalId: 'PUMP-101',
        name: 'PUMP-101',
        description: 'Main pump',
        tags: ['pump', 'primary'],
        parent: { space: 'my_space', externalId: 'AREA-01' },
        root: { space: 'my_space', externalId: 'ROOT' },
        path: [
          { space: 'my_space', externalId: 'ROOT' },
          { space: 'my_space', externalId: 'AREA-01' },
        ],
      };
      expect(results).toEqual([expected]);
    });

    it('throws when the API rejects', async () => {
      vi.mocked(client.instances.search).mockRejectedValue(new Error('Network error'));

      await expect(service.searchAssets('pump')).rejects.toThrow('Network error');
    });
  });

  describe('getAsset', () => {
    it('queries the asset by space + externalId with explicit properties', async () => {
      vi.mocked(client.instances.query).mockResolvedValue(mockQueryPage('asset', [makeAssetNode()]));

      const result = await service.getAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.query).toHaveBeenCalledWith(
        expect.objectContaining({
          with: expect.objectContaining({
            asset: expect.objectContaining({
              nodes: expect.objectContaining({
                filter: expect.objectContaining({
                  and: expect.arrayContaining([
                    expect.objectContaining({ hasData: expect.any(Array) }),
                    { equals: { property: ['node', 'space'], value: 'my_space' } },
                    { equals: { property: ['node', 'externalId'], value: 'PUMP-101' } },
                  ]),
                }),
              }),
            }),
          }),
          select: expect.objectContaining({
            asset: expect.objectContaining({
              sources: [
                expect.objectContaining({
                  source: expect.objectContaining({ externalId: 'CogniteAsset' }),
                  properties: expect.arrayContaining(['name', 'description', 'tags', 'parent', 'root', 'path']),
                }),
              ],
            }),
          }),
        }),
      );
      expect(client.instances.retrieve).not.toHaveBeenCalled();
      expect(result?.name).toBe('PUMP-101');
    });

    it('returns null when no item found', async () => {
      vi.mocked(client.instances.query).mockResolvedValue(mockQueryPage('asset', []));

      const result = await service.getAsset({ space: 'my_space', externalId: 'MISSING' });

      expect(result).toBeNull();
    });

    it('parses properties from implementing views when CogniteAsset path is absent', async () => {
      const node = {
        ...makeAssetNode(),
        properties: {
          cdf_cdm: {
            'CustomAsset/v1': {
              name: 'Custom pump',
              description: 'From extended view',
              tags: ['custom'],
            },
          },
        },
      };
      vi.mocked(client.instances.query).mockResolvedValue(mockQueryPage('asset', [node]));

      const result = await service.getAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(result?.name).toBe('Custom pump');
      expect(result?.description).toBe('From extended view');
      expect(result?.tags).toEqual(['custom']);
    });
  });

  describe('listTimeSeriesForAsset', () => {
    it('filters by containsAny on the assets property via instances.query', async () => {
      vi.mocked(client.instances.query).mockResolvedValue(mockQueryPage('timeSeries', [makeTsNode()]));

      await service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.query).toHaveBeenCalledWith(
        expect.objectContaining({
          with: expect.objectContaining({
            timeSeries: expect.objectContaining({
              nodes: expect.objectContaining({
                filter: expect.objectContaining({
                  and: expect.arrayContaining([
                    expect.objectContaining({ hasData: expect.any(Array) }),
                    {
                      containsAny: expect.objectContaining({
                        property: ['cdf_cdm', 'CogniteTimeSeries/v1', 'assets'],
                        values: [{ space: 'my_space', externalId: 'PUMP-101' }],
                      }),
                    },
                  ]),
                }),
              }),
            }),
          }),
        })
      );
      expect(client.instances.list).not.toHaveBeenCalled();
    });

    it('falls back to name and externalId matching when the assets relation is missing', async () => {
      const assetNode = {
        ...makeAssetNode(),
        externalId: 'LOPRMI10TA243',
        properties: {
          cdf_cdm: {
            'CogniteAsset/v1': {
              name: 'LOPRMI10TA243',
              description: '',
              tags: [],
              parent: null,
              root: null,
              path: [],
            },
          },
        },
      };
      const tsNode = {
        ...makeTsNode(),
        externalId: 'LOPRMI10TA243:good',
        properties: {
          cdf_cdm: {
            'CogniteTimeSeries/v1': {
              name: 'LOPRMI10TA243:good',
              description: 'Good quality',
              type: 'numeric',
              unit: null,
              assets: [],
            },
          },
        },
      };

      vi.mocked(client.instances.query)
        .mockResolvedValueOnce(mockQueryPage('timeSeries', []))
        .mockResolvedValueOnce(mockQueryPage('asset', [assetNode]));
      vi.mocked(client.instances.search).mockResolvedValue({ items: [tsNode] } as never);

      const results = await service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'LOPRMI10TA243' });

      expect(client.instances.search).toHaveBeenCalledWith(
        expect.objectContaining({
          view: expect.objectContaining({ externalId: 'CogniteTimeSeries' }),
          query: 'LOPRMI10TA243',
        })
      );
      expect(results).toHaveLength(1);
      expect(results[0]?.externalId).toBe('LOPRMI10TA243:good');
    });

    it('does not search when linked time series exist', async () => {
      vi.mocked(client.instances.query).mockResolvedValue(mockQueryPage('timeSeries', [makeTsNode()]));

      await service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.search).not.toHaveBeenCalled();
      expect(client.instances.retrieve).not.toHaveBeenCalled();
    });

    it('parses time series name, unit, and type', async () => {
      vi.mocked(client.instances.query).mockResolvedValue(mockQueryPage('timeSeries', [makeTsNode()]));

      const results = await service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      const expected: CdmTimeSeries = {
        space: 'my_space',
        externalId: 'TS-001',
        name: 'Discharge Pressure',
        description: 'Outlet pressure sensor',
        type: 'numeric',
        unit: 'bar',
      };
      expect(results).toEqual([expected]);
    });

    it('throws when the API rejects', async () => {
      vi.mocked(client.instances.query).mockRejectedValue(new Error('Server error'));

      await expect(
        service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' })
      ).rejects.toThrow('Server error');
    });
  });

  describe('getDatapoints', () => {
    it('calls datapoints.retrieve with instanceId', async () => {
      vi.mocked(client.datapoints.retrieve).mockResolvedValue([
        { datapoints: [{ timestamp: new Date('2026-06-01T00:00:00Z'), value: 42 }] },
      ] as never);

      await service.getDatapoints({ space: 'my_space', externalId: 'TS-001' }, '7d-ago', 'now');

      expect(client.datapoints.retrieve).toHaveBeenCalledWith(
        expect.objectContaining({
          items: [{ instanceId: { space: 'my_space', externalId: 'TS-001' } }],
          start: '7d-ago',
          end: 'now',
        })
      );
      expect(client.datapoints.retrieveLatest).not.toHaveBeenCalled();
    });

    it('maps datapoints to { timestamp, value }', async () => {
      const date = new Date('2026-06-01T00:00:00Z');
      vi.mocked(client.datapoints.retrieve).mockResolvedValue([
        { datapoints: [{ timestamp: date, value: 42 }] },
      ] as never);

      const result = await service.getDatapoints({ space: 'my_space', externalId: 'TS-001' }, '7d-ago', 'now');

      expect(result).toEqual([{ timestamp: date.getTime(), value: 42 }]);
    });

    it('parses numeric values returned as strings', async () => {
      const date = new Date('2026-06-01T00:00:00Z');
      vi.mocked(client.datapoints.retrieve).mockResolvedValue([
        { datapoints: [{ timestamp: date, value: '42.5' }] },
      ] as never);

      const result = await service.getDatapoints({ space: 'my_space', externalId: 'TS-001' }, '7d-ago', 'now');

      expect(result).toEqual([{ timestamp: date.getTime(), value: 42.5 }]);
    });

    it('falls back to a wider window when the recent window is empty', async () => {
      const date = new Date('2024-01-01T00:00:00Z');
      vi.mocked(client.datapoints.retrieve).mockImplementation(async (query) => {
        const item = query.items[0] as { instanceId?: { externalId: string } };
        if (query.start === '365d-ago' && item.instanceId?.externalId === 'LOPRMI10TA243:good') {
          return [{ datapoints: [{ timestamp: date, value: 12 }] }] as never;
        }
        return [] as never;
      });

      const result = await service.getDatapoints({ space: 'my_space', externalId: 'LOPRMI10TA243:good' }, '7d-ago', 'now');

      expect(result).toEqual([{ timestamp: date.getTime(), value: 12 }]);
    });

    it('resolves classic time series ids and ignores missing externalId errors', async () => {
      const date = new Date('2024-01-01T00:00:00Z');
      vi.mocked(client.timeseries.retrieve).mockResolvedValue([
        { id: 12345, externalId: 'LOPRFI10LIDI988' },
      ] as never);
      vi.mocked(client.datapoints.retrieve).mockImplementation(async (query) => {
        const item = query.items[0] as { id?: number; externalId?: string };
        if (item.id === 12345 || item.externalId === 'LOPRFI10LIDI988') {
          return [{ datapoints: [{ timestamp: date, value: 7 }] }] as never;
        }
        if (item.externalId === 'LOPRFI10LIDI988:good') {
          throw makeError(400);
        }
        return [] as never;
      });

      const result = await service.getDatapoints(
        { space: 'my_space', externalId: 'LOPRFI10LIDI988:good' },
        '7d-ago',
        'now',
      );

      expect(client.timeseries.retrieve).toHaveBeenCalledWith(
        [{ externalId: 'LOPRFI10LIDI988:good' }, { externalId: 'LOPRFI10LIDI988' }],
        { ignoreUnknownIds: true },
      );
      expect(result).toEqual([{ timestamp: date.getTime(), value: 7 }]);
    });

    it('uses retrieveLatest when historical windows return no datapoints', async () => {
      const date = new Date('2024-01-01T00:00:00Z');
      vi.mocked(client.datapoints.retrieve).mockResolvedValue([] as never);
      vi.mocked(client.datapoints.retrieveLatest).mockResolvedValue([
        { datapoints: [{ timestamp: date, value: 99 }] },
      ] as never);

      const result = await service.getDatapoints({ space: 'my_space', externalId: 'TS-001' }, '7d-ago', 'now');

      expect(client.datapoints.retrieveLatest).toHaveBeenCalled();
      expect(result).toEqual([{ timestamp: date.getTime(), value: 99 }]);
    });

    it('returns empty array when no datapoints are available', async () => {
      vi.mocked(client.datapoints.retrieve).mockResolvedValue([]);
      vi.mocked(client.datapoints.retrieveLatest).mockResolvedValue([]);

      const result = await service.getDatapoints({ space: 'my_space', externalId: 'TS-001' }, '7d-ago', 'now');

      expect(result).toEqual([]);
    });
  });

  describe('listActivitiesForAsset', () => {
    it('filters by containsAny on the assets property and sorts descending via instances.query', async () => {
      vi.mocked(client.instances.query).mockResolvedValue(mockQueryPage('activities', [makeActivityNode()]));

      await service.listActivitiesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.query).toHaveBeenCalledWith(
        expect.objectContaining({
          with: expect.objectContaining({
            activities: expect.objectContaining({
              nodes: expect.objectContaining({
                filter: expect.objectContaining({
                  and: expect.arrayContaining([
                    expect.objectContaining({ hasData: expect.any(Array) }),
                    {
                      containsAny: expect.objectContaining({
                        property: ['cdf_cdm', 'CogniteActivity/v1', 'assets'],
                      }),
                    },
                  ]),
                }),
              }),
            }),
          }),
          select: expect.objectContaining({
            activities: expect.objectContaining({
              sort: expect.arrayContaining([
                expect.objectContaining({
                  property: ['cdf_cdm', 'CogniteActivity/v1', 'startTime'],
                  direction: 'descending',
                }),
              ]),
            }),
          }),
        })
      );
      expect(client.instances.list).not.toHaveBeenCalled();
    });

    it('parses activity properties', async () => {
      vi.mocked(client.instances.query).mockResolvedValue(mockQueryPage('activities', [makeActivityNode()]));

      const results = await service.listActivitiesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      const expected: CdmActivity = {
        space: 'my_space',
        externalId: 'WO-001',
        name: 'Bearing replacement',
        description: 'Replace main bearing',
        startTime: '2026-06-01T08:00:00Z',
        endTime: '2026-06-01T12:00:00Z',
        scheduledStartTime: '2026-06-01T07:00:00Z',
        scheduledEndTime: '2026-06-01T13:00:00Z',
      };
      expect(results).toEqual([expected]);
    });
  });

  describe('listFilesForAsset', () => {
    it('filters by containsAny on the CogniteFile/v1 assets property via instances.list', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({ items: [makeFileNode()] });

      await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.list).toHaveBeenCalledWith(
        expect.objectContaining({
          instanceType: 'node',
          sources: [expect.objectContaining({ source: expect.objectContaining({ externalId: 'CogniteFile' }) })],
          filter: expect.objectContaining({
            and: expect.arrayContaining([
              expect.objectContaining({ hasData: expect.any(Array) }),
              { equals: { property: ['node', 'space'], value: 'my_space' } },
              {
                containsAny: expect.objectContaining({
                  property: ['cdf_cdm', 'CogniteFile/v1', 'assets'],
                  values: [{ space: 'my_space', externalId: 'PUMP-101' }],
                }),
              },
            ]),
          }),
        }),
      );
      expect(client.instances.query).not.toHaveBeenCalled();
    });

    it('finds files in the asset space by scanning assets relations when containsAny returns nothing', async () => {
      const fileNode = makeFileNode();
      vi.mocked(client.instances.list)
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({ items: [fileNode] });
      vi.mocked(client.instances.search).mockResolvedValue({ items: [] });

      const results = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(results).toHaveLength(1);
      expect(results[0]?.externalId).toBe('FILE-001');
    });

    it('uses instances.search with containsAny when list lookups return nothing', async () => {
      const fileNode = makeFileNode();
      vi.mocked(client.instances.list)
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({ items: [] });
      vi.mocked(client.instances.search).mockResolvedValue({ items: [fileNode] } as never);

      const results = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.search).toHaveBeenCalledWith(
        expect.objectContaining({
          view: expect.objectContaining({ externalId: 'CogniteFile' }),
          filter: {
            containsAny: expect.objectContaining({
              property: ['cdf_cdm', 'CogniteFile/v1', 'assets'],
              values: [{ space: 'my_space', externalId: 'PUMP-101' }],
            }),
          },
        }),
      );
      const searchCall = vi.mocked(client.instances.search).mock.calls[0]?.[0];
      expect(JSON.stringify(searchCall?.filter ?? {})).not.toContain('hasData');
      expect(searchCall?.properties).toEqual([
        'name',
        'description',
        'mimeType',
        'directory',
      ]);
      expect(results).toHaveLength(1);
    });

    it('falls back to name and externalId matching when the assets relation is missing', async () => {
      const assetNode = {
        ...makeAssetNode(),
        externalId: 'LOPRFI10LIDI988',
        properties: {
          cdf_cdm: {
            'CogniteAsset/v1': {
              name: 'LOPRFI10LIDI988',
              description: '',
              tags: [],
              parent: null,
              root: null,
              path: [],
            },
          },
        },
      };
      const fileNode = {
        ...makeFileNode(),
        externalId: 'LOPRFI10LIDI988-pid',
        properties: {
          cdf_cdm: {
            'CogniteFile/v1': {
              name: 'LOPRFI10LIDI988 P&ID',
              description: 'Process diagram',
              mimeType: 'application/pdf',
              isUploaded: true,
              uploadedTime: '2026-05-01T10:00:00Z',
              category: { space: 'cdf_cdm', externalId: 'piping-diagram' },
              directory: '/engineering/LOPRFI10LIDI988',
              assets: [],
            },
          },
        },
      };

      vi.mocked(client.instances.list)
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({ items: [] });
      vi.mocked(client.instances.query).mockResolvedValue(mockQueryPage('asset', [assetNode]));
      vi.mocked(client.instances.search).mockResolvedValue({ items: [fileNode] } as never);

      const results = await service.listFilesForAsset({ space: 'my_space', externalId: 'LOPRFI10LIDI988' });

      expect(client.instances.search).toHaveBeenCalledWith(
        expect.objectContaining({
          view: expect.objectContaining({ externalId: 'CogniteFile' }),
          query: 'LOPRFI10LIDI988',
        })
      );
      expect(results).toHaveLength(1);
      expect(results[0]?.externalId).toBe('LOPRFI10LIDI988-pid');
    });

    it('does not search when linked files exist', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({ items: [makeFileNode()] });

      await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.search).not.toHaveBeenCalled();
      expect(client.instances.retrieve).not.toHaveBeenCalled();
    });

    it('parses file properties including mimeType, isUploaded, uploadedTime, and directory', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({ items: [makeFileNode()] });
      vi.mocked(client.files.retrieve).mockResolvedValue([
        makeFileInfo({
          id: 99,
          uploaded: true,
          uploadedTime: new Date('2026-05-01T10:00:00Z'),
          instanceId: { space: 'my_space', externalId: 'FILE-001' },
        }),
      ]);

      const results = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      const expected: CdmFile = {
        space: 'my_space',
        externalId: 'FILE-001',
        internalId: 99,
        name: 'P&ID Diagram',
        description: 'Main process flow diagram',
        mimeType: 'application/pdf',
        isUploaded: true,
        uploadedTime: '2026-05-01T10:00:00Z',
        category: 'piping-diagram',
        directory: '/engineering/pid',
      };
      expect(results).toEqual([expected]);
    });

    it('defaults isUploaded to false when upload properties are absent', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({
        items: [makeFileNode({ isUploaded: undefined, uploadedTime: undefined })],
      });

      const [file] = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(file.isUploaded).toBe(false);
    });

    it('treats file as uploaded when uploadedTime is set but isUploaded is absent', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({
        items: [makeFileNode({ isUploaded: undefined, uploadedTime: '2026-05-01T10:00:00Z' })],
      });
      vi.mocked(client.files.retrieve).mockResolvedValue([
        makeFileInfo({
          id: 99,
          uploaded: true,
          uploadedTime: new Date('2026-05-01T10:00:00Z'),
          instanceId: { space: 'my_space', externalId: 'FILE-001' },
        }),
      ]);

      const [file] = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(file.isUploaded).toBe(true);
      expect(file.internalId).toBe(99);
    });

    it('uses Files API uploaded flag when DM metadata says isUploaded is false', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({
        items: [makeFileNode({ isUploaded: false, uploadedTime: undefined })],
      });
      vi.mocked(client.files.retrieve).mockResolvedValue([
        makeFileInfo({
          id: 42,
          uploaded: true,
          mimeType: 'application/pdf',
          uploadedTime: new Date('2026-05-01T10:00:00Z'),
          instanceId: { space: 'my_space', externalId: 'FILE-001' },
        }),
      ]);

      const [file] = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.files.retrieve).toHaveBeenCalledWith(
        [{ instanceId: { space: 'my_space', externalId: 'FILE-001' } }],
        { ignoreUnknownIds: true },
      );
      expect(file.isUploaded).toBe(true);
      expect(file.internalId).toBe(42);
    });

    it('marks file as not uploaded when Files API has no uploaded content', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({
        items: [makeFileNode({ isUploaded: true, uploadedTime: '2026-05-01T10:00:00Z' })],
      });
      vi.mocked(client.files.retrieve).mockResolvedValue([
        makeFileInfo({
          id: 42,
          uploaded: false,
          instanceId: { space: 'my_space', externalId: 'FILE-001' },
        }),
      ]);

      const [file] = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(file.isUploaded).toBe(false);
    });

    it('marks file as not uploaded when Files API has no record for the instance', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({
        items: [makeFileNode({ isUploaded: true, uploadedTime: '2026-05-01T10:00:00Z' })],
      });
      vi.mocked(client.files.retrieve).mockResolvedValue([]);

      const [file] = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(file.isUploaded).toBe(false);
      expect(file.internalId).toBeNull();
    });

    it('sets category to null when absent', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({
        items: [makeFileNode({ category: undefined })],
      });

      const [file] = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(file.category).toBeNull();
    });

    it('throws when the API rejects', async () => {
      vi.mocked(client.instances.list).mockRejectedValue(new Error('Server error'));

      await expect(
        service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' })
      ).rejects.toThrow('Server error');
    });
  });

  describe('cursor-based pagination', () => {
    it('follows nextCursor and merges results across pages for listTimeSeriesForAsset', async () => {
      const page1Ts = makeTsNode({ name: 'Page1 TS' });
      const page2Ts = { ...makeTsNode(), externalId: 'TS-002', properties: { cdf_cdm: { 'CogniteTimeSeries/v1': { name: 'Page2 TS', description: '', type: 'numeric', unit: null } } } };

      vi.mocked(client.instances.query)
        .mockResolvedValueOnce(mockQueryPage('timeSeries', [page1Ts], 'cursor-abc'))
        .mockResolvedValueOnce(mockQueryPage('timeSeries', [page2Ts]));

      const results = await service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.query).toHaveBeenCalledTimes(2);
      expect(client.instances.query).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ cursors: { timeSeries: 'cursor-abc' } })
      );
      expect(results).toHaveLength(2);
      expect(results[0].name).toBe('Page1 TS');
      expect(results[1].name).toBe('Page2 TS');
    });

    it('follows nextCursor and merges results across pages for listActivitiesForAsset', async () => {
      const page2 = { ...makeActivityNode(), externalId: 'WO-002', properties: { cdf_cdm: { 'CogniteActivity/v1': { name: 'Page2 WO', description: '', startTime: null, endTime: null, scheduledStartTime: null, scheduledEndTime: null } } } };

      vi.mocked(client.instances.query)
        .mockResolvedValueOnce(mockQueryPage('activities', [makeActivityNode()], 'cursor-xyz'))
        .mockResolvedValueOnce(mockQueryPage('activities', [page2]));

      const results = await service.listActivitiesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.query).toHaveBeenCalledTimes(2);
      expect(results).toHaveLength(2);
    });

    it('follows nextCursor and merges results across pages for listFilesForAsset', async () => {
      const page2 = { ...makeFileNode(), externalId: 'FILE-002' };

      vi.mocked(client.instances.list)
        .mockResolvedValueOnce({ items: [makeFileNode()], nextCursor: 'cursor-123' })
        .mockResolvedValueOnce({ items: [page2] });

      const results = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(results).toHaveLength(2);
    });

    it('stops fetching when nextCursor is absent', async () => {
      vi.mocked(client.instances.query).mockResolvedValue(mockQueryPage('timeSeries', [makeTsNode()]));

      await service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.query).toHaveBeenCalledTimes(1);
    });

    it('respects the maxItems cap and stops fetching when reached', async () => {
      vi.mocked(client.instances.query).mockResolvedValue(
        mockQueryPage(
          'timeSeries',
          Array.from({ length: 100 }, (_, i) => ({ ...makeTsNode(), externalId: `TS-${i}` })),
          'always-more',
        ),
      );

      const results = await service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.query).toHaveBeenCalledTimes(10);
      expect(results).toHaveLength(1000);
    });
  });

  // ---------------------------------------------------------------------------
  // Retry integration — tests showing the executor seam wires up correctly
  // ---------------------------------------------------------------------------

  describe('retry integration', () => {
    it('retries a 429 on searchAssets and returns the successful result', async () => {
      const mockSleep = vi.fn().mockResolvedValue(undefined);
      const retryService = new CdmApiService(client, makeTestRetryExecutor(mockSleep));

      vi.mocked(client.instances.search)
        .mockRejectedValueOnce(makeError(429))
        .mockResolvedValue({ items: [makeAssetNode()] });

      const results = await retryService.searchAssets('pump');

      expect(client.instances.search).toHaveBeenCalledTimes(2);
      expect(mockSleep).toHaveBeenCalledOnce();
      expect(results).toHaveLength(1);
    });

    it('retries a 429 on getAsset', async () => {
      const mockSleep = vi.fn().mockResolvedValue(undefined);
      const retryService = new CdmApiService(client, makeTestRetryExecutor(mockSleep));

      vi.mocked(client.instances.query)
        .mockRejectedValueOnce(makeError(429))
        .mockResolvedValue(mockQueryPage('asset', [makeAssetNode()]));

      await retryService.getAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.query).toHaveBeenCalledTimes(2);
      expect(mockSleep).toHaveBeenCalledOnce();
    });

    it('retries a 429 on an individual pagination page (listTimeSeriesForAsset)', async () => {
      const mockSleep = vi.fn().mockResolvedValue(undefined);
      const retryService = new CdmApiService(client, makeTestRetryExecutor(mockSleep));

      vi.mocked(client.instances.query)
        .mockRejectedValueOnce(makeError(429))
        .mockResolvedValueOnce(mockQueryPage('timeSeries', [makeTsNode({ name: 'TS-Page1' })], 'c1'))
        .mockResolvedValueOnce(mockQueryPage('timeSeries', [makeTsNode({ name: 'TS-Page2' })]));

      const results = await retryService.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(mockSleep).toHaveBeenCalledOnce();
      expect(client.instances.query).toHaveBeenCalledTimes(3);
      expect(results).toHaveLength(2);
    });

    it('uses Retry-After header for delay on 429', async () => {
      const mockSleep = vi.fn().mockResolvedValue(undefined);
      const retryService = new CdmApiService(client, makeTestRetryExecutor(mockSleep));

      const errWithHeader = Object.assign(makeError(429), { headers: { 'retry-after': '20' } });
      vi.mocked(client.instances.search)
        .mockRejectedValueOnce(errWithHeader)
        .mockResolvedValue({ items: [] });
      vi.mocked(client.instances.list)
        .mockResolvedValueOnce({ items: [] })
        .mockResolvedValueOnce({ items: [] });

      await retryService.searchAssets('x');

      expect(mockSleep).toHaveBeenCalledWith(20_000);
    });

    it('propagates non-retryable errors without retrying', async () => {
      const mockSleep = vi.fn().mockResolvedValue(undefined);
      const retryService = new CdmApiService(client, makeTestRetryExecutor(mockSleep));

      vi.mocked(client.instances.search).mockRejectedValue(makeError(404));

      await expect(retryService.searchAssets('x')).rejects.toMatchObject({ status: 404 });
      expect(client.instances.search).toHaveBeenCalledOnce();
      expect(mockSleep).not.toHaveBeenCalled();
    });

    it('propagates the error after exhausting maxAttempts', async () => {
      const mockSleep = vi.fn().mockResolvedValue(undefined);
      const exhaustedExecutor = createRetryExecutor({
        runner: { run: <T>(fn: () => Promise<T>) => fn() },
        retryOptions: { maxAttempts: 2, baseDelayMs: 50, maxDelayMs: 1_000 },
        policyDeps: { now: () => 0, random: () => 0.5, sleep: mockSleep },
      });
      const retryService = new CdmApiService(client, exhaustedExecutor);

      vi.mocked(client.instances.search).mockRejectedValue(makeError(429));

      await expect(retryService.searchAssets('x')).rejects.toMatchObject({ status: 429 });
      expect(client.instances.search).toHaveBeenCalledTimes(2);
      expect(mockSleep).toHaveBeenCalledOnce();
    });
  });
});
