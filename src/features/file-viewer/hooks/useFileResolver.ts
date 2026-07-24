/* eslint-disable */
import { useState, useEffect, useRef } from 'react';
import type { CogniteClient, FileInfo } from '@cognite/sdk';
import type { FileSource, UseFileResolverResult } from '../types';
import { inferMimeTypeFromUrl } from '../mimeTypes';
import type { FileResolutionClient } from '../fileResolution';
import { resolveFileDownloadConfig } from '../fileResolution';

/**
 * Narrow client interface — only the capabilities this hook uses directly.
 * Extends {@link FileResolutionClient} because the client is forwarded to
 * `resolveFileDownloadConfig` after the file metadata is fetched.
 */
export interface FileResolverClient extends FileResolutionClient {
  files: {
    retrieve: CogniteClient['files']['retrieve'];
  };
}

// ============================================================================
// Helpers
// ============================================================================

function mergeFileHints(
  fileInfo: FileInfo,
  source: Extract<FileSource, { type: 'instanceId' } | { type: 'internalId' }>,
): FileInfo {
  const name = fileInfo.name ?? source.name ?? undefined;
  const mimeType = fileInfo.mimeType ?? source.mimeType ?? undefined;
  if (name === fileInfo.name && mimeType === fileInfo.mimeType) return fileInfo;
  return { ...fileInfo, name, mimeType };
}

function fileNotFoundError(
  source: Extract<FileSource, { type: 'instanceId' } | { type: 'internalId' }>,
): Error {
  if (source.type === 'instanceId') {
    return new Error(
      `No file content found for ${source.space}/${source.externalId}. The document record may exist without uploaded bytes in CDF.`,
    );
  }
  return new Error(`No file content found for file id ${source.id}.`);
}

function getSourceKey(source: FileSource): string {
  switch (source.type) {
    case 'instanceId':
      return `inst:${source.space}/${source.externalId}`;
    case 'internalId':
      return `id:${source.id}`;
    case 'url':
      return `url:${source.url}\0${source.mimeType ?? ''}`;
  }
}

const INITIAL: UseFileResolverResult = {
  isLoading: true,
  error: null,
};

// ============================================================================
// Hook
// ============================================================================

/**
 * Resolves a {@link FileSource} to a download URL and MIME type.
 *
 * - `url` sources are returned directly (no client needed).
 * - `internalId` and `instanceId` sources use the CogniteClient to fetch
 *   metadata and resolve a download URL (with caching).
 */
export function useFileResolver(
  source: FileSource,
  client?: FileResolverClient,
): UseFileResolverResult {
  const [result, setResult] = useState<UseFileResolverResult>(INITIAL);
  const sourceKey = getSourceKey(source);
  const cancelRef = useRef(0);

  useEffect(() => {
    const id = ++cancelRef.current;
    const cancelled = () => id !== cancelRef.current;

    async function resolve() {
      setResult(INITIAL);

      try {
        // ----- URL source: no client needed -----
        if (source.type === 'url') {
          const mimeType = source.mimeType ?? inferMimeTypeFromUrl(source.url);
          setResult({
            url: source.url,
            mimeType: mimeType ?? '',
            isLoading: false,
            error: null,
          });
          return;
        }

        // ----- CDF sources: client is required -----
        if (!client) {
          throw new Error(
            'CogniteClient is required for instanceId and internalId sources',
          );
        }

        // Build the lookup identifier the SDK expects
        const idParam =
          source.type === 'internalId'
            ? { id: source.id }
            : {
                instanceId: {
                  space: source.space,
                  externalId: source.externalId,
                },
              };

        const [fileInfo] = await client.files.retrieve([idParam]);
        if (cancelled()) return;
        if (!fileInfo) {
          throw fileNotFoundError(source);
        }
        if (!fileInfo.uploaded) {
          throw new Error('File content has not been uploaded to CDF yet.');
        }

        const fileWithHints = mergeFileHints(fileInfo, source);
        const resolved = await resolveFileDownloadConfig(client, fileWithHints);
        if (cancelled()) return;

        // Derive instanceId — prefer the one returned by the API,
        // fall back to what the caller passed for instanceId sources.
        const instanceId = fileInfo.instanceId
          ? {
              space: fileInfo.instanceId.space,
              externalId: fileInfo.instanceId.externalId,
            }
          : source.type === 'instanceId'
            ? { space: source.space, externalId: source.externalId }
            : undefined;

        setResult({
          url: resolved.url,
          mimeType: resolved.mimeType,
          fileInfo: fileWithHints,
          instanceId,
          isLoading: false,
          error: null,
        });
      } catch (err) {
        if (cancelled()) return;
        setResult({
          isLoading: false,
          error: err instanceof Error ? err : new Error(String(err)),
        });
      }
    }

    resolve();
  }, [sourceKey, client]);

  return result;
}
