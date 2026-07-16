/**
 * Retry-specific tests for useDocumentAnnotations.
 *
 * Kept in a separate file so this worker starts with a clean heap, decoupled
 * from the large-array tests in useDocumentAnnotations.test.ts (10k edges).
 */
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createRetryExecutor,
  type RetryExecutor,
} from '../../../lib/cdf/CdfTaskRunner';

import type { AnnotationClient } from './useDocumentAnnotations';
import { clearAnnotationCache, useDocumentAnnotations } from './useDocumentAnnotations';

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
  props?: Record<string, unknown>;
}) {
  return {
    instanceType: 'edge' as const,
    space: 'ann',
    externalId: partial.externalId,
    type: { space: 'cdf_cdm', externalId: 'diagrams.AssetLink' },
    endNode: { space: 's', externalId: 'ASSET-1' },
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

function makeError(status: number): Error & { status: number } {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

function makeTestRetryExecutor(
  sleepFn: (ms: number) => Promise<void> = vi.fn().mockResolvedValue(undefined),
): RetryExecutor {
  return createRetryExecutor({
    runner: { run: <T>(fn: () => Promise<T>) => fn() },
    policyDeps: { now: () => 0, random: () => 0.5, sleep: sleepFn },
  });
}

// ---------------------------------------------------------------------------

describe('useDocumentAnnotations — retry integration', () => {
  afterEach(() => {
    clearAnnotationCache();
    vi.restoreAllMocks();
  });

  it('retries a 429 on the first annotation page and returns results', async () => {
    const mockSleep = vi.fn().mockResolvedValue(undefined);
    const mockQuery = vi
      .fn()
      .mockRejectedValueOnce(makeError(429))
      .mockResolvedValue({ items: { annotations: [makeEdge({ externalId: 'e1' })] } });

    const client = makeAnnotationClient({ instances: { query: mockQuery } });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, {
        enabled: true,
        executor: makeTestRetryExecutor(mockSleep),
      })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mockQuery).toHaveBeenCalledTimes(2);
    expect(mockSleep).toHaveBeenCalledOnce();
    expect(result.current.annotations).toHaveLength(1);
    expect(result.current.error).toBeNull();
  });

  it('retries a 429 on a subsequent pagination page', async () => {
    const mockSleep = vi.fn().mockResolvedValue(undefined);
    const mockQuery = vi
      .fn()
      .mockResolvedValueOnce({
        items: { annotations: [makeEdge({ externalId: 'p1-0' }), makeEdge({ externalId: 'p1-1' })] },
        nextCursor: { annotations: 'cursor-2' },
      })
      .mockRejectedValueOnce(makeError(429))
      .mockResolvedValueOnce({
        items: { annotations: [makeEdge({ externalId: 'p2-final' })] },
      });

    const client = makeAnnotationClient({ instances: { query: mockQuery } });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, {
        enabled: true,
        executor: makeTestRetryExecutor(mockSleep),
      })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mockSleep).toHaveBeenCalledOnce();
    expect(mockQuery).toHaveBeenCalledTimes(3); // page1 + 429 + retry
    expect(result.current.annotations).toHaveLength(3); // 2 from page 1 + 1 from page 2
  });

  it('uses Retry-After header for the sleep duration', async () => {
    const mockSleep = vi.fn().mockResolvedValue(undefined);
    const errWithHeader = Object.assign(makeError(429), { headers: { 'retry-after': '5' } });
    const mockQuery = vi
      .fn()
      .mockRejectedValueOnce(errWithHeader)
      .mockResolvedValue({ items: { annotations: [] } });

    const client = makeAnnotationClient({ instances: { query: mockQuery } });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, {
        enabled: true,
        executor: makeTestRetryExecutor(mockSleep),
      })
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mockSleep).toHaveBeenCalledWith(5_000, expect.any(AbortSignal));
  });

  it('surfaces non-retryable errors to the UI without retrying', async () => {
    const mockSleep = vi.fn().mockResolvedValue(undefined);
    const mockQuery = vi.fn().mockRejectedValue(makeError(403));

    const client = makeAnnotationClient({ instances: { query: mockQuery } });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, {
        enabled: true,
        executor: makeTestRetryExecutor(mockSleep),
      })
    );

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(mockQuery).toHaveBeenCalledOnce();
    expect(mockSleep).not.toHaveBeenCalled();
  });

  it('propagates the error after exhausting maxAttempts on 429', async () => {
    const mockSleep = vi.fn().mockResolvedValue(undefined);
    const exhaustedExecutor = createRetryExecutor({
      runner: { run: <T>(fn: () => Promise<T>) => fn() },
      retryOptions: { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: 100 },
      policyDeps: { now: () => 0, random: () => 0.5, sleep: mockSleep },
    });
    const mockQuery = vi.fn().mockRejectedValue(makeError(429));
    const client = makeAnnotationClient({ instances: { query: mockQuery } });

    const { result } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, {
        enabled: true,
        executor: exhaustedExecutor,
      })
    );

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(mockQuery).toHaveBeenCalledTimes(2);
    expect(mockSleep).toHaveBeenCalledOnce();
  });

  it('aborts a retry delay on unmount without scheduling another query', async () => {
    const sleepStarted = createDeferred<void>();
    const sleep = vi.fn((_ms: number, signal?: AbortSignal) => {
      signal?.addEventListener('abort', () => sleepStarted.reject(createAbortError()), { once: true });
      return sleepStarted.promise;
    });
    const executor = createRetryExecutor({
      runner: { run: <T>(fn: () => Promise<T>) => fn() },
      policyDeps: { now: () => 0, random: () => 0.5, sleep },
    });
    const query = vi.fn().mockRejectedValue(makeError(429));
    const client = makeAnnotationClient({ instances: { query } });

    const { unmount } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, {
        enabled: true,
        executor,
      })
    );

    await waitFor(() => expect(sleep).toHaveBeenCalledOnce());
    unmount();
    await Promise.resolve();

    expect(query).toHaveBeenCalledOnce();
  });

  it('does not start a subsequent page after unmount while an active query completes', async () => {
    const response = createDeferred<{
      items: { annotations: [] };
      nextCursor: { annotations: string };
    }>();
    const query = vi.fn(() => response.promise);
    const client = makeAnnotationClient({ instances: { query } });

    const { unmount } = renderHook(() =>
      useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, {
        enabled: true,
        executor: makeTestRetryExecutor(),
      })
    );

    await waitFor(() => expect(query).toHaveBeenCalledOnce());
    unmount();
    response.resolve({
      items: { annotations: [] },
      nextCursor: { annotations: 'next-page' },
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(query).toHaveBeenCalledOnce();
  });

  it('aborts a retry delay when annotations are disabled', async () => {
    const sleepStarted = createDeferred<void>();
    const sleep = vi.fn((_ms: number, signal?: AbortSignal) => {
      signal?.addEventListener('abort', () => sleepStarted.reject(createAbortError()), { once: true });
      return sleepStarted.promise;
    });
    const executor = createRetryExecutor({
      runner: { run: <T>(fn: () => Promise<T>) => fn() },
      policyDeps: { now: () => 0, random: () => 0.5, sleep },
    });
    const query = vi.fn().mockRejectedValue(makeError(429));
    const client = makeAnnotationClient({ instances: { query } });

    const { rerender } = renderHook(
      ({ enabled }) => useDocumentAnnotations(client, { space: 's', externalId: 'FILE-1' }, 1, {
        enabled,
        executor,
      }),
      { initialProps: { enabled: true } },
    );

    await waitFor(() => expect(sleep).toHaveBeenCalledOnce());
    rerender({ enabled: false });
    await Promise.resolve();

    expect(query).toHaveBeenCalledOnce();
  });

  it('aborts a retry delay when the file id is removed', async () => {
    const sleepStarted = createDeferred<void>();
    const sleep = vi.fn((_ms: number, signal?: AbortSignal) => {
      signal?.addEventListener('abort', () => sleepStarted.reject(createAbortError()), { once: true });
      return sleepStarted.promise;
    });
    const executor = createRetryExecutor({
      runner: { run: <T>(fn: () => Promise<T>) => fn() },
      policyDeps: { now: () => 0, random: () => 0.5, sleep },
    });
    const query = vi.fn().mockRejectedValue(makeError(429));
    const client = makeAnnotationClient({ instances: { query } });

    const initialProps: { instanceId: { space: string; externalId: string } | undefined } = {
      instanceId: { space: 's', externalId: 'FILE-1' },
    };
    const { rerender } = renderHook(
      ({ instanceId }: { instanceId: { space: string; externalId: string } | undefined }) => useDocumentAnnotations(client, instanceId, 1, {
        enabled: true,
        executor,
      }),
      { initialProps },
    );

    await waitFor(() => expect(sleep).toHaveBeenCalledOnce());
    rerender({ instanceId: undefined });
    await Promise.resolve();

    expect(query).toHaveBeenCalledOnce();
  });
});

function createAbortError(): Error {
  const error = new Error('The operation was aborted');
  error.name = 'AbortError';
  return error;
}

function createDeferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (reason: unknown) => void } {
  let resolve: (value: T) => void = () => {};
  let reject: (reason: unknown) => void = () => {};
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}
