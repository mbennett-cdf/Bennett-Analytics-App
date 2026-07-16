/* eslint-disable */
import { useState, useEffect, useRef, useMemo } from 'react';
import type { CogniteClient, EdgeDefinition } from '@cognite/sdk';
import type {
  DocumentAnnotation,
  AnnotationResourceType,
  UseDocumentAnnotationsResult,
} from '../types';
import { viewIdentity } from '../../../config/model';
import { globalCdfRetryExecutor, type RetryExecutor } from '../../../lib/cdf/CdfTaskRunner';
import { throwIfAborted } from '../../../lib/cdf/retryPolicy';

/** Narrow client interface — only the capabilities this hook actually uses. */
export interface AnnotationClient {
  project: string;
  instances: {
    query: CogniteClient['instances']['query'];
  };
}

// ============================================================================
// CDM constants
// ============================================================================

const diagramAnnotationView = viewIdentity('diagramAnnotation');
const DIAGRAM_ANNOTATION_PROP_PATH = `${diagramAnnotationView.externalId}/${diagramAnnotationView.version}`;

export const ANNOTATION_PAGE_SIZE = 1_000;
export const ANNOTATION_TOTAL_CAP = 10_000;
export const ANNOTATION_MAX_PAGES = 20;

// ============================================================================
// Cache
// ============================================================================

const STALE_TIME = 5 * 60 * 1000; // 5 minutes
const MAX_CACHE_SIZE = 50;

interface CacheEntry {
  data: DocumentAnnotation[];
  timestamp: number;
}

const annotationCache = new Map<string, CacheEntry>();

/** Cache key scoped by project + file instance. */
function fileCacheKey(project: string, space: string, externalId: string): string {
  return JSON.stringify([project, space, externalId]);
}

function evictStaleAnnotations(): void {
  const now = Date.now();
  for (const [key, entry] of annotationCache) {
    if (now - entry.timestamp > STALE_TIME) annotationCache.delete(key);
  }
  if (annotationCache.size > MAX_CACHE_SIZE) {
    for (const key of Array.from(annotationCache.keys()).slice(0, annotationCache.size - MAX_CACHE_SIZE)) {
      annotationCache.delete(key);
    }
  }
}

export function clearAnnotationCache(): void {
  annotationCache.clear();
}

// ============================================================================
// Helpers
// ============================================================================

interface CdmAnnotationProps {
  status?: string;
  startNodeText?: string;
  startNodeYMax?: number;
  startNodeYMin?: number;
  startNodeXMax?: number;
  startNodeXMin?: number;
  startNodePageNumber?: number;
}

function getResourceType(annotationType: string): AnnotationResourceType {
  const lower = annotationType.toLowerCase();
  if (lower.includes('asset')) return 'asset';
  if (lower.includes('file')) return 'file';
  if (lower.includes('timeseries') || lower.includes('time_series'))
    return 'timeSeries';
  if (lower.includes('sequence')) return 'sequence';
  if (lower.includes('event')) return 'event';
  if (lower.includes('diagram')) return 'diagram';
  return 'unknown';
}

function mapEdgeToAnnotation(
  edge: EdgeDefinition,
  containerId: string,
  propPath: string,
): DocumentAnnotation | undefined {
  const props: CdmAnnotationProps | undefined =
    edge.properties?.[diagramAnnotationView.space]?.[propPath];
  if (!props || props.status === 'Rejected') return undefined;

  const xMin = Number(props.startNodeXMin ?? 0);
  const xMax = Number(props.startNodeXMax ?? 0);
  const yMin = Number(props.startNodeYMin ?? 0);
  const yMax = Number(props.startNodeYMax ?? 0);
  const annotationType =
    edge.type?.externalId ?? 'diagrams.AssetLink';

  return {
    id: `${containerId}-${edge.space}-${edge.externalId}`,
    x: Math.min(xMin, xMax),
    y: Math.min(yMin, yMax),
    width: Math.abs(xMax - xMin),
    height: Math.abs(yMax - yMin),
    page: Number(props.startNodePageNumber ?? 1),
    resourceType: getResourceType(annotationType),
    linkedResource: edge.endNode
      ? { space: edge.endNode.space, externalId: edge.endNode.externalId }
      : undefined,
    text: props.startNodeText ?? undefined,
    annotationType,
  };
}

// ============================================================================
// Fetcher
// ============================================================================

/**
 * Fetches all annotation pages.
 * Each individual query call goes through `executor` so concurrency control
 * and retry are applied per-request rather than per-loop.
 */
async function fetchAllAnnotations(
  client: AnnotationClient,
  space: string,
  externalId: string,
  executor: RetryExecutor,
  signal: AbortSignal,
): Promise<DocumentAnnotation[]> {
  const containerId = `${space}:${externalId}`;
  const propPath = DIAGRAM_ANNOTATION_PROP_PATH;

  const annotations: DocumentAnnotation[] = [];
  let cursor: string | undefined;
  let pageCount = 0;

  do {
    throwIfAborted(signal);
    // SDK v10.10 exposes query(params) only, so an active HTTP request cannot
    // receive this signal; cancellation prevents queued retries and later pages.
    const response = await executor.execute(
      () => client.instances.query({
        with: {
          files: {
            nodes: {
              filter: {
                and: [
                  {
                    equals: {
                      property: ['node', 'externalId'],
                      value: externalId,
                    },
                  },
                  {
                    equals: {
                      property: ['node', 'space'],
                      value: space,
                    },
                  },
                ],
              },
            },
          },
          annotations: {
            edges: {
              from: 'files',
              direction: 'outwards',
            },
            limit: ANNOTATION_PAGE_SIZE,
          },
        },
        select: {
          annotations: {
            sources: [
              {
                source: {
                  ...viewIdentity('diagramAnnotation'),
                  type: 'view' as const,
                },
                properties: [
                  'status',
                  'startNodeText',
                  'startNodeYMax',
                  'startNodeYMin',
                  'startNodeXMax',
                  'startNodeXMin',
                  'startNodePageNumber',
                ],
              },
            ],
            limit: ANNOTATION_PAGE_SIZE,
          },
        },
        cursors: cursor ? { annotations: cursor } : undefined,
      }),
      signal,
    );
    pageCount += 1;

    const edges = (response.items?.annotations ?? []).filter(
      (a) => a.instanceType === 'edge',
    );
    const mappedAnnotations = edges.flatMap((edge) => {
      const annotation = mapEdgeToAnnotation(edge, containerId, propPath);
      return annotation ? [annotation] : [];
    });
    const remaining = ANNOTATION_TOTAL_CAP - annotations.length;
    annotations.push(...mappedAnnotations.slice(0, remaining));

    if (annotations.length >= ANNOTATION_TOTAL_CAP) break;

    cursor = response.nextCursor?.annotations;
  } while (cursor && pageCount < ANNOTATION_MAX_PAGES);

  throwIfAborted(signal);
  return annotations;
}

// ============================================================================
// Hook
// ============================================================================

interface AnnotationState {
  allAnnotations: DocumentAnnotation[];
  isLoading: boolean;
  error: Error | null;
}

const INITIAL_STATE: AnnotationState = {
  allAnnotations: [],
  isLoading: false,
  error: null,
};

export function useDocumentAnnotations(
  client: AnnotationClient | undefined,
  instanceId: { space: string; externalId: string } | undefined,
  currentPage: number = 1,
  options?: { enabled?: boolean; executor?: RetryExecutor },
): UseDocumentAnnotationsResult {
  const enabled = options?.enabled ?? true;
  const executor = options?.executor ?? globalCdfRetryExecutor;
  const [state, setState] = useState<AnnotationState>(INITIAL_STATE);
  const cancelRef = useRef(0);
  // Keep a ref to the current executor so it can be used inside the effect
  // without appearing in the dependency array.  The executor is an
  // implementation detail of *how* to fetch; changing it should not restart
  // an in-flight request, only future requests.
  const executorRef = useRef(executor);
  executorRef.current = executor;

  const space = instanceId?.space;
  const extId = instanceId?.externalId;
  const project = client?.project;

  useEffect(() => {
    if (!enabled || !client || !space || !extId || !project) {
      setState(INITIAL_STATE);
      return;
    }

    const id = ++cancelRef.current;
    const abortController = new AbortController();
    const cancelled = () => id !== cancelRef.current;

    const key = fileCacheKey(project, space, extId);
    const cached = annotationCache.get(key);
    if (cached && Date.now() - cached.timestamp < STALE_TIME) {
      setState({ allAnnotations: cached.data, isLoading: false, error: null });
      return;
    }

    setState((prev) => ({ ...prev, isLoading: true, error: null }));

    fetchAllAnnotations(client, space, extId, executorRef.current, abortController.signal)
      .then((data) => {
        if (cancelled()) return;
        annotationCache.set(key, { data, timestamp: Date.now() });
        evictStaleAnnotations();
        setState({ allAnnotations: data, isLoading: false, error: null });
      })
      .catch((err) => {
        if (cancelled()) return;
        setState({
          allAnnotations: [],
          isLoading: false,
          error: err instanceof Error ? err : new Error(String(err)),
        });
      });
    return () => {
      abortController.abort();
      cancelRef.current++;
    };
  }, [client, project, space, extId, enabled]);

  const annotations = useMemo(
    () => state.allAnnotations.filter((a) => a.page === currentPage),
    [state.allAnnotations, currentPage],
  );

  return { annotations, isLoading: state.isLoading, error: state.error };
}
