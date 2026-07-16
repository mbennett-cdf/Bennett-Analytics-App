import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Label,
  Loader,
  Separator,
} from '@cognite/aura/components';
import { IconX } from '@tabler/icons-react';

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

export function AssetSearch({ query, onQueryChange, results, isSearching, error, onSelect }: AssetSearchProps) {
  const showDropdown = query.trim().length > 0;

  return (
    <div className="relative w-full">
      <Label htmlFor="asset-search" className="mb-1.5 block">
        Find equipment
      </Label>

      <Command shouldFilter={false} className="relative">
        <div className="relative flex items-center rounded-lg border border-border bg-muted-background transition-colors focus-within:border-border-emphasized focus-within:bg-background">
          <CommandInput
            id="asset-search"
            placeholder="Search by tag, name, or description…"
            value={query}
            onValueChange={onQueryChange}
            aria-label="Search assets"
            className="flex-1"
          />
          {query.trim().length > 0 && !isSearching && (
            <button
              aria-label="Clear search"
              className="mr-2 rounded p-0.5 text-muted-foreground hover:text-foreground focus:outline-none"
              onClick={() => onQueryChange('')}
            >
              <IconX className="size-3.5" />
            </button>
          )}
          {isSearching && <Loader size={14} aria-hidden className="mr-2 shrink-0" />}
        </div>

        {showDropdown && (
          <div className="absolute top-full left-0 right-0 z-20 mt-1 overflow-hidden rounded-xl border border-border bg-popover-background shadow-default">
            <CommandList aria-label="Asset search results">
              {isSearching ? (
                <div className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground">
                  <Loader size={14} aria-hidden />
                  <span>Searching…</span>
                </div>
              ) : error ? (
                <ErrorState error={error} compact />
              ) : (
                <>
                  <CommandEmpty className="text-center">
                    No assets found for &ldquo;{query}&rdquo;
                  </CommandEmpty>
                  <CommandGroup heading="Assets">
                    {results.map((asset) => (
                      <CommandItem
                        key={`${asset.space}/${asset.externalId}`}
                        value={asset.externalId}
                        onSelect={() => onSelect(asset)}
                        className="flex flex-col items-start gap-0.5"
                      >
                        <span className="font-medium text-sm">{asset.name}</span>
                        {asset.description && (
                          <span className="text-xs text-muted-foreground line-clamp-1">{asset.description}</span>
                        )}
                        {asset.tags.length > 0 && (
                          <span className="text-xs text-muted-foreground">{asset.tags.join(' · ')}</span>
                        )}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                  {results.length > 0 && (
                    <>
                      <Separator />
                      <div className="px-4 py-2 text-xs text-muted-foreground">
                        {results.length} result{results.length !== 1 ? 's' : ''}
                      </div>
                    </>
                  )}
                </>
              )}
            </CommandList>
          </div>
        )}
      </Command>
    </div>
  );
}
