import { Badge, Shimmer } from '@cognite/aura/components';
import { lazy, Suspense } from 'react';

import { ErrorBoundary } from '../../../ui/ErrorBoundary';
import { ErrorState } from '../../../ui/ErrorState';
import type { CdmTimeSeries, DataPoint, NodeRef } from '../services/types';

const TimeSeriesChart = lazy(async () => {
  const module = await import('./TimeSeriesChart');
  return { default: module.TimeSeriesChart };
});

export function TimeSeriesChartLoadError() {
  return <ErrorState error="Unable to load the time-series chart." className="mx-4 my-3" />;
}

interface TimeSeriesPanelProps {
  timeSeries: CdmTimeSeries[];
  isLoadingList: boolean;
  listError: string | null;
  activeRef: NodeRef | null;
  onSelect: (ref: NodeRef | null) => void;
  datapoints: DataPoint[];
  isLoadingDatapoints: boolean;
  datapointsError: string | null;
}

const TYPE_LABEL: Record<string, string> = {
  numeric: 'Numeric',
  string: 'String',
  state: 'State',
};

function TableSkeleton() {
  return (
    <div className="divide-y divide-border">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3">
          <Shimmer className="h-4 w-2/5">Loading</Shimmer>
          <Shimmer className="h-4 w-1/6">Loading</Shimmer>
          <Shimmer className="h-4 w-1/6">Loading</Shimmer>
        </div>
      ))}
    </div>
  );
}

export function TimeSeriesPanel({
  timeSeries,
  isLoadingList,
  listError,
  activeRef,
  onSelect,
  datapoints,
  isLoadingDatapoints,
  datapointsError,
}: TimeSeriesPanelProps) {
  const activeSeries = activeRef
    ? timeSeries.find((ts) => ts.space === activeRef.space && ts.externalId === activeRef.externalId) ?? null
    : null;

  if (isLoadingList) return <TableSkeleton />;

  if (listError) {
    return <ErrorState error={listError} className="mx-4 my-3" />;
  }

  if (timeSeries.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-sm text-muted-foreground">
        No time series linked to this asset
      </p>
    );
  }

  return (
    <div aria-label="Time series" className="flex w-full flex-col">
      <section
        aria-label="Time series preview"
        aria-live="polite"
        className="w-full border-b border-border px-4 pb-4"
      >
        {activeRef ? (
          <>
            <h4 className="text-sm font-medium leading-5">
              {activeSeries?.name ?? 'Selected time series'}
            </h4>
            <p className="mb-3 text-xs leading-4 text-muted-foreground">
              Showing last 7 days of data (up to 1 year when recent data is unavailable)
            </p>
            <div className="min-h-[220px]">
              {isLoadingDatapoints ? (
                <Shimmer className="h-[220px] w-full">Loading</Shimmer>
              ) : datapointsError ? (
                <ErrorState error={datapointsError} className="my-3" />
              ) : (
                <ErrorBoundary fallback={<TimeSeriesChartLoadError />}>
                  <Suspense
                    fallback={
                      <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">
                        Loading chart…
                      </div>
                    }
                  >
                    <TimeSeriesChart datapoints={datapoints} unit={activeSeries?.unit ?? null} />
                  </Suspense>
                </ErrorBoundary>
              )}
            </div>
          </>
        ) : (
          <p className="flex h-[268px] items-center justify-center text-sm text-muted-foreground">
            Select a time series below to preview its recent data
          </p>
        )}
      </section>

      <div className="w-full max-h-[40vh] overflow-y-auto overflow-x-auto" aria-label="Time series list">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-card-background">
            <tr className="border-b border-border">
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Name</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Unit</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
            </tr>
          </thead>
          <tbody>
            {timeSeries.map((ts) => {
              const isActive =
                activeRef?.space === ts.space && activeRef?.externalId === ts.externalId;
              return (
                <tr
                  key={`${ts.space}/${ts.externalId}`}
                  className={`cursor-pointer border-b border-border transition-colors last:border-0 ${
                    isActive
                      ? 'bg-active-muted-background text-active-foreground'
                      : 'hover:bg-accent-background'
                  }`}
                  aria-pressed={isActive}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelect({ space: ts.space, externalId: ts.externalId })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect({ space: ts.space, externalId: ts.externalId });
                    }
                  }}
                >
                  <td className="px-4 py-2.5 font-medium">{ts.name}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{ts.unit ?? '—'}</td>
                  <td className="px-4 py-2.5">
                    {ts.type ? (
                      <Badge variant="mountain" background>
                        {TYPE_LABEL[ts.type] ?? ts.type}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
