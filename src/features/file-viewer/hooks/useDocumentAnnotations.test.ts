import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PASSTHROUGH_EXECUTOR } from '../../../lib/cdf/CdfTaskRunner';

import type { AnnotationClient } from './useDocumentAnnotations';
import {
  ANNOTATION_MAX_PAGES,
  ANNOTATION_PAGE_SIZE,
  ANNOTATION_TOTAL_CAP,
  clearAnnotationCache,
  useDocumentAnnotations,
} from './useDocumentAnnotations';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeAnnotationClient(overrides: Partial<AnnotationClient> = {}): AnnotationClient {
  return {
    project: 'publicdatacdm',
    instances: { query: vi.fn<AnnotationClient['instances']['query']>() },
    ...overrides,
  };
}

function makeEdge(partial: {
  externalId: string;
  typeExternalId?: string;
  props?: Record<string, unknown>;
  endNode?: { space: string; externalId: string } | null;
}) {
  return {
    instanceType: 'edge' as const,
    space: 'ann',
    externalId: partial.externalId,
    type: { space: 'cdf_cdm', externalId: partial.typeExternalId ?? 'diagrams.AssetLink' },
    endNode: partial.endNode === null ? undefined : (partial.endNode ?? { space: 's', externalId: 'ASSET-1' }),
    properties: {
      cdf_cdm: {
        'CogniteDiagramAnnotation/v1': {
          status: 'Approved',
          startNodeText: 'TAG-1',
          startNodeXMin: 0.1,
          startNodeXMax: 0.3,
          startNodeYMin: 0.2,
          startNodeYMax: 0.4,
          startNodePageNumber: 1,
          ...partial.props,
        },
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Existing behavior — all tests pass PASSTHROUGH_EXECUTOR so they are
// decoupled from retry timing and the global runner state.
// ---------------------------------------------------------------------------

describe('useDocumentAnnotations', () => {
  afterEach(() => {
    clearAnnotationCache();
    vi.restoreAllMocks();
  });

  it('returns empty state when disabled or missing ids', () => {
    const client = makeAnnotationClient({ instances: { query: vi.fn() } });
    const { result } = renderHook(() =>
      useDocumentAnnotations(client, undefined, 1, { enabled: true, executor: PASSTHROUGH_EXECUTOR })
    );
    expect(result.current.annotations).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(client.instances.query).not.toHaveBeenCalled();
  });

  it('fetches, maps, and filters annotations by page', async () => {
    const client = makeAnnotationClient({
      project: 'publicdatacdm',
      instances: {
        query: vi.fn().mockResolvedValue({
          items: {
            annotations: [
              makeEdge({ externalId: 'e1' }),
              makeEdge({
                externalId: 'e2',
                props: { startNodePageNumber: 2, startNodeText: 'PAGE-2' },
                typeExternalId: 'diagrams.FileLink',
              }),
              makeEdge({
                externalId: 'e3',
                props: { status: 'Rejected' },
              }),
              {
                instanceType: 'node',
                space: 'ann',
                externalId: 'not-edge',
              },
            ],
          },
        }),
      },
    });

    const { result, rerender } = renderHook(
      ({ page }) =>
        useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, page, { enabled: true, executor: PASSTHROUGH_EXECUTOR }),
      { initialProps: { page: 1 } }
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.annotations).toHaveLength(1);
    expect(result.current.annotations[0]).toMatchObject({
      text: 'TAG-1',
      page: 1,
      resourceType: 'asset',
      linkedResource: { space: 's', externalId: 'ASSET-1' },
    });

    rerender({ page: 2 });
    expect(result.current.annotations).toHaveLength(1);
    expect(result.current.annotations[0].text).toBe('PAGE-2');
    expect(result.current.annotations[0].resourceType).toBe('file');
  });

  it('paginates while nextCursor is present', async () => {
    const mockQuery = vi
      .fn()
      .mockResolvedValueOnce({
        items: {
          annotations: Array.from({ length: ANNOTATION_PAGE_SIZE }, (_, i) =>
            makeEdge({ externalId: `e-${i}`, props: { startNodePageNumber: 1 } })
          ),
        },
        nextCursor: { annotations: 'cursor-2' },
      })
      .mockResolvedValueOnce({
        items: {
          annotations: [makeEdge({ externalId: 'last', props: { startNodePageNumber: 1 } })],
        },
      });
    const client = makeAnnotationClient({ instances: { query: mockQuery } });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true, executor: PASSTHROUGH_EXECUTOR })
    );

    await waitFor(() => expect(result.current.annotations.length).toBe(ANNOTATION_PAGE_SIZE + 1));
    expect(client.instances.query).toHaveBeenCalledTimes(2);
    expect(client.instances.query).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        with: expect.objectContaining({
          annotations: expect.objectContaining({ limit: ANNOTATION_PAGE_SIZE }),
        }),
        select: expect.objectContaining({
          annotations: expect.objectContaining({ limit: ANNOTATION_PAGE_SIZE }),
        }),
      })
    );
    expect(client.instances.query).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        cursors: { annotations: 'cursor-2' },
      })
    );
  });

  it('stops after the maximum page count when cursors continue', async () => {
    const mockQuery = vi.fn().mockImplementation(() =>
      Promise.resolve({
        items: { annotations: [] },
        nextCursor: { annotations: 'repeating-cursor' },
      })
    );
    const client = makeAnnotationClient({ project: 'p', instances: { query: mockQuery } });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true, executor: PASSTHROUGH_EXECUTOR })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.annotations).toEqual([]);
    expect(mockQuery).toHaveBeenCalledTimes(ANNOTATION_MAX_PAGES);
  });

  it('stops pagination at the total cap and makes no further requests', async () => {
    const mockQuery = vi.fn();

    for (let i = 0; i <= ANNOTATION_MAX_PAGES; i++) {
      mockQuery.mockResolvedValueOnce({
        items: {
          annotations: Array.from({ length: ANNOTATION_PAGE_SIZE }, (_, j) =>
            makeEdge({ externalId: `p${i}-e${j}`, props: { startNodePageNumber: 1 } })
          ),
        },
        nextCursor: { annotations: `cursor-${i + 1}` },
      });
    }

    const client = makeAnnotationClient({ project: 'p', instances: { query: mockQuery } });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true, executor: PASSTHROUGH_EXECUTOR })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.annotations.length).toBe(ANNOTATION_TOTAL_CAP);
    expect(mockQuery).toHaveBeenCalledTimes(ANNOTATION_TOTAL_CAP / ANNOTATION_PAGE_SIZE);
  });

  it('applies the result cap after rejecting unusable edges', async () => {
    const rejected = Array.from({ length: ANNOTATION_PAGE_SIZE }, (_, i) =>
      makeEdge({ externalId: `rejected-${i}`, props: { status: 'Rejected' } })
    );
    const unmappable = {
      ...makeEdge({ externalId: 'unmappable' }),
      properties: {},
    };
    const useful = Array.from({ length: ANNOTATION_PAGE_SIZE }, (_, i) =>
      makeEdge({ externalId: `useful-${i}` })
    );
    const query = vi.fn().mockResolvedValue({
      items: { annotations: [...rejected, unmappable, ...useful] },
    });
    const client = makeAnnotationClient({ project: 'p', instances: { query } });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true, executor: PASSTHROUGH_EXECUTOR })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.annotations).toHaveLength(ANNOTATION_PAGE_SIZE);
    expect(result.current.annotations[0].id).toContain('useful-0');
  });

  it('continues past rejected pages until the useful result cap', async () => {
    const rejectedPages = ANNOTATION_MAX_PAGES - ANNOTATION_TOTAL_CAP / ANNOTATION_PAGE_SIZE;
    const mockQuery = vi.fn();

    for (let i = 0; i < rejectedPages; i++) {
      mockQuery.mockResolvedValueOnce({
        items: {
          annotations: Array.from({ length: ANNOTATION_PAGE_SIZE }, (_, j) =>
            makeEdge({ externalId: `rejected-${i}-${j}`, props: { status: 'Rejected' } })
          ),
        },
        nextCursor: { annotations: `rejected-cursor-${i + 1}` },
      });
    }

    for (let i = 0; i < ANNOTATION_TOTAL_CAP / ANNOTATION_PAGE_SIZE; i++) {
      mockQuery.mockResolvedValueOnce({
        items: {
          annotations: Array.from({ length: ANNOTATION_PAGE_SIZE }, (_, j) =>
            makeEdge({ externalId: `useful-${i}-${j}` })
          ),
        },
        nextCursor: { annotations: `useful-cursor-${i + 1}` },
      });
    }

    const client = makeAnnotationClient({ project: 'p', instances: { query: mockQuery } });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true, executor: PASSTHROUGH_EXECUTOR })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.annotations).toHaveLength(ANNOTATION_TOTAL_CAP);
    expect(mockQuery).toHaveBeenCalledTimes(ANNOTATION_MAX_PAGES);
  });

  it('does not over-collect when the last page would exceed the cap', async () => {
    const fullPages = ANNOTATION_TOTAL_CAP / ANNOTATION_PAGE_SIZE - 1;
    const mockQuery = vi.fn();

    for (let i = 0; i < fullPages; i++) {
      mockQuery.mockResolvedValueOnce({
        items: {
          annotations: Array.from({ length: ANNOTATION_PAGE_SIZE }, (_, j) =>
            makeEdge({ externalId: `p${i}-e${j}`, props: { startNodePageNumber: 1 } })
          ),
        },
        nextCursor: { annotations: `cursor-${i + 1}` },
      });
    }

    mockQuery.mockResolvedValueOnce({
      items: {
        annotations: Array.from({ length: ANNOTATION_PAGE_SIZE + 1 }, (_, j) =>
          makeEdge({ externalId: `last-${j}`, props: { startNodePageNumber: 1 } })
        ),
      },
      nextCursor: { annotations: 'should-never-follow' },
    });

    const client = makeAnnotationClient({ project: 'p', instances: { query: mockQuery } });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true, executor: PASSTHROUGH_EXECUTOR })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.annotations.length).toBe(ANNOTATION_TOTAL_CAP);
    expect(result.current.annotations[ANNOTATION_TOTAL_CAP - 1].id).toContain(
      `last-${ANNOTATION_PAGE_SIZE - 1}`
    );
    expect(result.current.annotations.some((annotation) =>
      annotation.id.includes(`last-${ANNOTATION_PAGE_SIZE}`)
    )).toBe(false);
    expect(mockQuery).toHaveBeenCalledTimes(fullPages + 1);
  });

  it('uses cache on second mount', async () => {
    const query = vi.fn().mockResolvedValue({
      items: { annotations: [makeEdge({ externalId: 'e1' })] },
    });
    const client = makeAnnotationClient({ instances: { query } });

    const first = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true, executor: PASSTHROUGH_EXECUTOR })
    );
    await waitFor(() => expect(first.result.current.isLoading).toBe(false));
    first.unmount();

    const second = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true, executor: PASSTHROUGH_EXECUTOR })
    );
    await waitFor(() => expect(second.result.current.annotations).toHaveLength(1));
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('surfaces fetch errors', async () => {
    const client = makeAnnotationClient({
      instances: { query: vi.fn().mockRejectedValue(new Error('query failed')) },
    });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true, executor: PASSTHROUGH_EXECUTOR })
    );

    await waitFor(() => expect(result.current.error?.message).toBe('query failed'));
  });

  it('maps resource types from annotation type ids', async () => {
    const client = makeAnnotationClient({
      instances: {
        query: vi.fn().mockResolvedValue({
          items: {
            annotations: [
              makeEdge({ externalId: 'ts', typeExternalId: 'diagrams.TimeSeriesLink' }),
              makeEdge({ externalId: 'seq', typeExternalId: 'diagrams.SequenceLink' }),
              makeEdge({ externalId: 'ev', typeExternalId: 'diagrams.EventLink' }),
              makeEdge({ externalId: 'diag', typeExternalId: 'diagrams.DiagramLink' }),
              makeEdge({ externalId: 'unk', typeExternalId: 'something.Else' }),
            ],
          },
        }),
      },
    });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true, executor: PASSTHROUGH_EXECUTOR })
    );

    await waitFor(() => expect(result.current.annotations).toHaveLength(5));
    expect(result.current.annotations.map((a) => a.resourceType)).toEqual([
      'timeSeries',
      'sequence',
      'event',
      'diagram',
      'unknown',
    ]);
  });


});
