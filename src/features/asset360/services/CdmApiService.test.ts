import type { CogniteClient } from '@cognite/sdk';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { CdmApiService } from './CdmApiService';
import type { CdmAsset, CdmTimeSeries, CdmActivity, CdmFile } from './types';

function makeClient(): CogniteClient {
  return {
    instances: {
      search: vi.fn(),
      list: vi.fn(),
      retrieve: vi.fn(),
    },
    datapoints: {
      retrieve: vi.fn(),
    },
  } as unknown as CogniteClient;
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

describe(CdmApiService.name, () => {
  let client: CogniteClient;
  let service: CdmApiService;

  beforeEach(() => {
    client = makeClient();
    service = new CdmApiService(client);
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
    it('retrieves the asset by space + externalId', async () => {
      vi.mocked(client.instances.retrieve).mockResolvedValue({ items: [makeAssetNode()] });

      const result = await service.getAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.retrieve).toHaveBeenCalledWith(
        expect.objectContaining({
          items: [{ instanceType: 'node', space: 'my_space', externalId: 'PUMP-101' }],
        })
      );
      expect(result?.name).toBe('PUMP-101');
    });

    it('returns null when no item found', async () => {
      vi.mocked(client.instances.retrieve).mockResolvedValue({ items: [] });

      const result = await service.getAsset({ space: 'my_space', externalId: 'MISSING' });

      expect(result).toBeNull();
    });
  });

  describe('listTimeSeriesForAsset', () => {
    it('filters by containsAny on the assets property', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({ items: [makeTsNode()] });

      await service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.list).toHaveBeenCalledWith(
        expect.objectContaining({
          filter: expect.objectContaining({
            and: expect.arrayContaining([
              expect.objectContaining({
                containsAny: expect.objectContaining({ property: ['cdf_cdm', 'CogniteTimeSeries/v1', 'assets'] }),
              }),
            ]),
          }),
        })
      );
    });

    it('parses time series name, unit, and type', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({ items: [makeTsNode()] });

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
      vi.mocked(client.instances.list).mockRejectedValue(new Error('Server error'));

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
    });

    it('maps datapoints to { timestamp, value }', async () => {
      const date = new Date('2026-06-01T00:00:00Z');
      vi.mocked(client.datapoints.retrieve).mockResolvedValue([
        { datapoints: [{ timestamp: date, value: 42 }] },
      ] as never);

      const result = await service.getDatapoints({ space: 'my_space', externalId: 'TS-001' }, '7d-ago', 'now');

      expect(result).toEqual([{ timestamp: date.getTime(), value: 42 }]);
    });

    it('returns empty array when no time series returned', async () => {
      vi.mocked(client.datapoints.retrieve).mockResolvedValue([]);

      const result = await service.getDatapoints({ space: 'my_space', externalId: 'TS-001' }, '7d-ago', 'now');

      expect(result).toEqual([]);
    });
  });

  describe('listActivitiesForAsset', () => {
    it('filters by containsAny on the assets property and sorts descending', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({ items: [makeActivityNode()] });

      await service.listActivitiesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.list).toHaveBeenCalledWith(
        expect.objectContaining({
          filter: expect.objectContaining({
            and: expect.arrayContaining([
              expect.objectContaining({
                containsAny: expect.objectContaining({
                  property: ['cdf_cdm', 'CogniteActivity/v1', 'assets'],
                }),
              }),
            ]),
          }),
          sort: expect.arrayContaining([
            expect.objectContaining({
              property: ['cdf_cdm', 'CogniteActivity/v1', 'startTime'],
              direction: 'descending',
            }),
          ]),
        })
      );
    });

    it('parses activity properties', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({ items: [makeActivityNode()] });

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
    it('filters by containsAny on the CogniteFile/v1 assets property', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({ items: [makeFileNode()] });

      await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.list).toHaveBeenCalledWith(
        expect.objectContaining({
          filter: expect.objectContaining({
            and: expect.arrayContaining([
              expect.objectContaining({
                containsAny: expect.objectContaining({
                  property: ['cdf_cdm', 'CogniteFile/v1', 'assets'],
                }),
              }),
            ]),
          }),
        })
      );
    });

    it('parses file properties including mimeType, isUploaded, uploadedTime, and directory', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({ items: [makeFileNode()] });

      const results = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      const expected: CdmFile = {
        space: 'my_space',
        externalId: 'FILE-001',
        internalId: null,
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

    it('defaults isUploaded to false when the property is absent', async () => {
      vi.mocked(client.instances.list).mockResolvedValue({
        items: [makeFileNode({ isUploaded: undefined })],
      });

      const [file] = await service.listFilesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(file.isUploaded).toBe(false);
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

      vi.mocked(client.instances.list)
        .mockResolvedValueOnce({ items: [page1Ts], nextCursor: 'cursor-abc' } as never)
        .mockResolvedValueOnce({ items: [page2Ts] } as never);

      const results = await service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.list).toHaveBeenCalledTimes(2);
      expect(client.instances.list).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ cursor: 'cursor-abc' })
      );
      expect(results).toHaveLength(2);
      expect(results[0].name).toBe('Page1 TS');
      expect(results[1].name).toBe('Page2 TS');
    });

    it('follows nextCursor and merges results across pages for listActivitiesForAsset', async () => {
      const page2 = { ...makeActivityNode(), externalId: 'WO-002', properties: { cdf_cdm: { 'CogniteActivity/v1': { name: 'Page2 WO', description: '', startTime: null, endTime: null, scheduledStartTime: null, scheduledEndTime: null } } } };

      vi.mocked(client.instances.list)
        .mockResolvedValueOnce({ items: [makeActivityNode()], nextCursor: 'cursor-xyz' } as never)
        .mockResolvedValueOnce({ items: [page2] } as never);

      const results = await service.listActivitiesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.list).toHaveBeenCalledTimes(2);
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
      vi.mocked(client.instances.list).mockResolvedValue({ items: [makeTsNode()] });

      await service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      expect(client.instances.list).toHaveBeenCalledTimes(1);
    });

    it('respects the maxItems cap and stops fetching when reached', async () => {
      // Simulate a cursor chain that would go on forever — we cap at 1000 items
      vi.mocked(client.instances.list).mockResolvedValue({
        items: Array.from({ length: 100 }, (_, i) => ({ ...makeTsNode(), externalId: `TS-${i}` })),
        nextCursor: 'always-more',
      });

      const results = await service.listTimeSeriesForAsset({ space: 'my_space', externalId: 'PUMP-101' });

      // 1000 / 100 per page = 10 calls
      expect(client.instances.list).toHaveBeenCalledTimes(10);
      expect(results).toHaveLength(1000);
    });
  });
});
