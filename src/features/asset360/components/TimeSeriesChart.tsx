import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

import type { DataPoint } from '../services/types';

interface TimeSeriesChartProps {
  datapoints: DataPoint[];
  unit: string | null;
}

function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function TimeSeriesChart({ datapoints, unit }: TimeSeriesChartProps) {
  if (datapoints.length === 0) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-muted-foreground" aria-label="No data">
        No data in the selected time range
      </div>
    );
  }

  return (
    <div aria-label="Time series chart">
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={datapoints} margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-gridlines)" />
          <XAxis
            dataKey="timestamp"
            tickFormatter={formatTimestamp}
            tick={{ fontSize: 11 }}
            stroke="var(--muted-foreground)"
          />
          <YAxis
            tick={{ fontSize: 11 }}
            stroke="var(--muted-foreground)"
            label={unit ? { value: unit, angle: -90, position: 'insideLeft', fontSize: 11 } : undefined}
          />
          <Tooltip
            labelFormatter={(v) => new Date(v as number).toLocaleString()}
            formatter={(v) => [`${v}${unit ? ` ${unit}` : ''}`, 'Value']}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="var(--chart-fjord-color-1)"
            dot={false}
            strokeWidth={2}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
