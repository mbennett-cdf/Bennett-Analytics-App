import { Shimmer } from '@cognite/aura/components';
import { IconCalendar } from '@tabler/icons-react';

import { ErrorState } from '../../../ui/ErrorState';
import type { CdmActivity } from '../services/types';

interface ActivitiesPanelProps {
  activities: CdmActivity[];
  isLoading: boolean;
  error: string | null;
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function TableSkeleton() {
  return (
    <div className="divide-y divide-border">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3">
          <Shimmer className="h-4 w-1/4">Loading</Shimmer>
          <Shimmer className="h-4 w-1/3">Loading</Shimmer>
          <Shimmer className="h-4 w-[14%]">Loading</Shimmer>
          <Shimmer className="h-4 w-[14%]">Loading</Shimmer>
        </div>
      ))}
    </div>
  );
}

export function ActivitiesPanel({ activities, isLoading, error }: ActivitiesPanelProps) {
  if (isLoading) return <TableSkeleton />;

  if (error) {
    return <ErrorState error={error} className="mx-4 my-3" />;
  }

  if (activities.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-muted-foreground">
        <IconCalendar className="size-8 opacity-40" aria-hidden />
        <p className="text-sm">No activities found for this asset</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto" aria-label="Activity list">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Work order</th>
            <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Description</th>
            <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground whitespace-nowrap">Start</th>
            <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground whitespace-nowrap">End</th>
          </tr>
        </thead>
        <tbody>
          {activities.map((a) => {
            const start = a.startTime ?? a.scheduledStartTime;
            const end = a.endTime ?? a.scheduledEndTime;
            return (
              <tr
                key={`${a.space}/${a.externalId}`}
                className="border-b border-border transition-colors last:border-0 hover:bg-accent-background"
              >
                <td className="px-4 py-3 font-medium">{a.name}</td>
                <td className="max-w-[200px] px-4 py-3 text-muted-foreground">
                  <span className="line-clamp-2">{a.description || '—'}</span>
                </td>
                <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                  <time dateTime={start ?? ''}>{formatDate(start)}</time>
                </td>
                <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                  <time dateTime={end ?? ''}>{formatDate(end)}</time>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
