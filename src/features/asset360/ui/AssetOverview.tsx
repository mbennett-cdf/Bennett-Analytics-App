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

  const breadcrumbItems = buildBreadcrumbItems(asset);

  return (
    <Card aria-label={`Asset overview for ${asset.name}`}>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-decorative-background-fjord text-decorative-foreground-fjord">
              <IconBuilding className="size-4" aria-hidden />
            </div>
            <CardTitle as="h2">{asset.name}</CardTitle>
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

      <CardContent>
        {asset.description && (
          <>
            <p className="text-sm text-secondary-foreground">{asset.description}</p>
            <Separator className="my-3" />
          </>
        )}

        {breadcrumbItems.length > 1 && (
          <Breadcrumb aria-label="Asset hierarchy">
            <BreadcrumbList>
              {breadcrumbItems.map((item, i) => (
                <BreadcrumbItem key={item}>
                  <BreadcrumbPage>
                    {item}
                  </BreadcrumbPage>
                  {i < breadcrumbItems.length - 1 && <BreadcrumbSeparator />}
                </BreadcrumbItem>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
        )}
      </CardContent>
    </Card>
  );
}
