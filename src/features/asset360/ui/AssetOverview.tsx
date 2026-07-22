import {
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Separator,
  Shimmer,
} from '@cognite/aura/components';
import { IconBuilding } from '@tabler/icons-react';

import { ErrorState } from '../../../ui/ErrorState';
import type { CdmAsset } from '../services/types';

interface AssetOverviewProps {
  asset: CdmAsset | null;
  isLoading: boolean;
  error: string | null;
}

function SkeletonOverview() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <Shimmer className="h-6 w-40">Loading</Shimmer>
          <Shimmer className="h-5 w-20">Loading</Shimmer>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-3">
          <Shimmer className="h-4 w-full">Loading</Shimmer>
          <Shimmer className="h-4 w-3/4">Loading</Shimmer>
          <Shimmer className="mt-1 h-4 w-1/2">Loading</Shimmer>
        </div>
      </CardContent>
    </Card>
  );
}

function formatNodeRef(ref: { space: string; externalId: string }): string {
  return `${ref.externalId} (${ref.space})`;
}

function buildBreadcrumbItems(asset: CdmAsset): string[] {
  const parts: string[] = [];
  const seen = new Set<string>();
  asset.path.forEach((p) => {
    if (!seen.has(p.externalId) && p.externalId !== asset.externalId) {
      seen.add(p.externalId);
      parts.push(p.externalId);
    }
  });
  parts.push(asset.name || asset.externalId);
  return parts;
}

export function AssetOverview({ asset, isLoading, error }: AssetOverviewProps) {
  if (isLoading) return <SkeletonOverview />;

  if (error) {
    return (
      <Card>
        <CardContent>
          <ErrorState error={error} className="my-4" />
        </CardContent>
      </Card>
    );
  }

  if (!asset) return null;

  const displayName = asset.name || asset.externalId;
  const breadcrumbItems = buildBreadcrumbItems(asset);
  const detailRows: { label: string; value: string }[] = [
    { label: 'External ID', value: asset.externalId },
    { label: 'Space', value: asset.space },
  ];
  if (asset.parent) detailRows.push({ label: 'Parent', value: formatNodeRef(asset.parent) });
  if (asset.root) detailRows.push({ label: 'Root', value: formatNodeRef(asset.root) });

  return (
    <Card aria-label={`Asset overview for ${displayName}`}>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-decorative-background-fjord text-decorative-foreground-fjord">
              <IconBuilding className="size-4" aria-hidden />
            </div>
            <div>
              <CardTitle as="h2">{displayName}</CardTitle>
              {asset.name && asset.name !== asset.externalId && (
                <p className="text-xs text-muted-foreground">{asset.externalId}</p>
              )}
            </div>
          </div>

          {asset.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label="Tags">
              {asset.tags.map((tag) => (
                <Badge key={tag} variant="mountain" background>
                  {tag}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {asset.description && (
          <p className="text-sm text-secondary-foreground">{asset.description}</p>
        )}

        {breadcrumbItems.length > 1 && (
          <Breadcrumb aria-label="Asset hierarchy">
            <BreadcrumbList>
              {breadcrumbItems.map((item, i) => (
                <BreadcrumbItem key={item}>
                  <BreadcrumbPage>{item}</BreadcrumbPage>
                  {i < breadcrumbItems.length - 1 && <BreadcrumbSeparator />}
                </BreadcrumbItem>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
        )}

        {(asset.description || breadcrumbItems.length > 1) && <Separator />}

        <dl className="grid gap-2 text-sm" aria-label="Asset properties">
          {detailRows.map((row) => (
            <div key={row.label} className="grid grid-cols-[7rem_1fr] gap-2">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="font-mono text-xs break-all">{row.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
