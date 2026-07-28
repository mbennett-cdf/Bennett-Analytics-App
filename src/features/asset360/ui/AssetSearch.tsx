import { Label, Loader, Separator } from '@cognite/aura/components';
import { IconSearch, IconX } from '@tabler/icons-react';

import { ErrorState } from '../../../ui/ErrorState';
import type { CdmAsset } from '../services/types';

interface AssetSearchProps {
  query: string;
  onQueryChange: (q: string) => void;
  results: CdmAsset[];
  isSearching: boolean;
  error: string | null;
  onSelect: (asset: CdmAsset) => void;
}

const RESULTS_LIST_ID = 'asset-search-results';

/**
 * Root is the site/plant and parent the enclosing equipment, so together they
 * separate assets that share a display name. Space is the last resort for the
 * same tag ingested into more than one space.
 */
function contextParts(asset: CdmAsset): string[] {
  const parts: string[] = [];
  if (asset.root && asset.root.externalId !== asset.externalId) parts.push(asset.root.externalId);
  if (asset.parent && asset.parent.externalId !== asset.root?.externalId) {
    parts.push(asset.parent.externalId);
  }
  return parts.length > 0 ? parts : [asset.space];
}

export function AssetSearch({ query, onQueryChange, results, isSearching, error, onSelect }: AssetSearchProps) {
  const showDropdown = query.trim().length > 0;

  return (
    <div className="w-full">
      <Label htmlFor="asset-search" className="mb-1.5 block">
        Find equipment
      </Label>

      <div className="relative isolate w-full">
        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-muted-background px-3 transition-colors focus-within:border-border-emphasized focus-within:bg-background">
          <IconSearch className="size-4 shrink-0 text-muted-foreground opacity-50" aria-hidden />
          <input
            id="asset-search"
            type="text"
            placeholder="Search by tag or name…"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            role="combobox"
            aria-expanded={showDropdown}
            aria-controls={showDropdown ? RESULTS_LIST_ID : undefined}
            aria-autocomplete="list"
            aria-label="Search assets"
            className="h-10 min-w-0 flex-1 text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          {query.trim().length > 0 && !isSearching && (
            <button
              type="button"
              aria-label="Clear search"
              className="rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-emphasized"
              onClick={() => onQueryChange('')}
            >
              <IconX className="size-3.5" aria-hidden />
            </button>
          )}
          {isSearching && <Loader size={14} aria-hidden className="shrink-0" />}
        </div>

        {showDropdown && (
          <div
            id={RESULTS_LIST_ID}
            role="listbox"
            aria-label="Asset search results"
            className="absolute top-[calc(100%+0.25rem)] left-0 right-0 z-50 max-h-75 overflow-y-auto rounded-xl border border-border bg-popover-background text-popover-foreground shadow-default"
          >
            {isSearching ? (
              <div className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground">
                <Loader size={14} aria-hidden />
                <span>Searching…</span>
              </div>
            ) : error ? (
              <ErrorState error={error} compact />
            ) : results.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                No assets found for &ldquo;{query}&rdquo;
              </p>
            ) : (
              <>
                <ul className="py-1">
                  {results.map((asset) => (
                    <li key={`${asset.space}/${asset.externalId}`}>
                      <button
                        type="button"
                        role="option"
                        className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm transition-colors hover:bg-accent-background focus-visible:bg-accent-background focus-visible:outline-none"
                        onClick={() => onSelect(asset)}
                      >
                        <span className="w-full truncate font-medium">
                          {asset.name || asset.externalId}
                        </span>
                        <span className="flex w-full min-w-0 items-baseline gap-1.5 text-xs text-muted-foreground">
                          {asset.name && asset.name !== asset.externalId && (
                            <>
                              <span className="shrink-0 font-mono">{asset.externalId}</span>
                              <span aria-hidden>·</span>
                            </>
                          )}
                          <span className="truncate">{contextParts(asset).join(' › ')}</span>
                        </span>
                        {asset.description && (
                          <span className="text-xs text-muted-foreground line-clamp-1">{asset.description}</span>
                        )}
                        {asset.tags.length > 0 && (
                          <span className="text-xs text-muted-foreground">{asset.tags.join(' · ')}</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
                <Separator />
                <div className="px-4 py-2 text-xs text-muted-foreground">
                  {results.length} result{results.length !== 1 ? 's' : ''}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
