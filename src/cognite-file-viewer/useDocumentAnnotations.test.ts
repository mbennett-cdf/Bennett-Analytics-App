import type { CogniteClient } from '@cognite/sdk';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { clearAnnotationCache, useDocumentAnnotations } from './useDocumentAnnotations';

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

describe('useDocumentAnnotations', () => {
  afterEach(() => {
    clearAnnotationCache();
    vi.restoreAllMocks();
  });

  it('returns empty state when disabled or missing ids', () => {
    const client = { project: 'p', instances: { query: vi.fn() } } as unknown as CogniteClient;
    const { result } = renderHook(() =>
      useDocumentAnnotations(client, undefined, 1, { enabled: true })
    );
    expect(result.current.annotations).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(client.instances.query).not.toHaveBeenCalled();
  });

  it('fetches, maps, and filters annotations by page', async () => {
    const client = {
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
    } as unknown as CogniteClient;

    const { result, rerender } = renderHook(
      ({ page }) =>
        useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, page, { enabled: true }),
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
    const client = {
      project: 'publicdatacdm',
      instances: {
        query: vi
          .fn()
          .mockResolvedValueOnce({
            items: {
              annotations: Array.from({ length: 10_000 }, (_, i) =>
                makeEdge({ externalId: `e-${i}`, props: { startNodePageNumber: 1 } })
              ),
            },
            nextCursor: { annotations: 'cursor-2' },
          })
          .mockResolvedValueOnce({
            items: {
              annotations: [makeEdge({ externalId: 'last', props: { startNodePageNumber: 1 } })],
            },
          }),
      },
    } as unknown as CogniteClient;

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true })
    );

    await waitFor(() => expect(result.current.annotations.length).toBe(10_001));
    expect(client.instances.query).toHaveBeenCalledTimes(2);
  });

  it('uses cache on second mount', async () => {
    const query = vi.fn().mockResolvedValue({
      items: { annotations: [makeEdge({ externalId: 'e1' })] },
    });
    const client = { project: 'publicdatacdm', instances: { query } } as unknown as CogniteClient;

    const first = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true })
    );
    await waitFor(() => expect(first.result.current.isLoading).toBe(false));
    first.unmount();

    const second = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true })
    );
    await waitFor(() => expect(second.result.current.annotations).toHaveLength(1));
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('surfaces fetch errors', async () => {
    const client = {
      project: 'publicdatacdm',
      instances: { query: vi.fn().mockRejectedValue(new Error('query failed')) },
    } as unknown as CogniteClient;

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true })
    );

    await waitFor(() => expect(result.current.error?.message).toBe('query failed'));
  });

  it('maps resource types from annotation type ids', async () => {
    const client = {
      project: 'publicdatacdm',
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
    } as unknown as CogniteClient;

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, { enabled: true })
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
