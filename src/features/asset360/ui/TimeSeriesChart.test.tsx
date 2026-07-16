import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { TimeSeriesChart } from './TimeSeriesChart';

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  LineChart: ({ children }: { children: React.ReactNode }) => <div data-testid="line-chart">{children}</div>,
  Line: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
}));

describe('TimeSeriesChart', () => {
  it('shows empty state when there are no datapoints', () => {
    render(<TimeSeriesChart datapoints={[]} unit={null} />);
    expect(screen.getByLabelText('No data')).toHaveTextContent('No data in the selected time range');
  });

  it('renders a chart when datapoints exist', () => {
    render(
      <TimeSeriesChart
        datapoints={[
          { timestamp: 1_000, value: 10 },
          { timestamp: 2_000, value: 20 },
        ]}
        unit="bar"
      />
    );
    expect(screen.getByLabelText('Time series chart')).toBeInTheDocument();
    expect(screen.getByTestId('line-chart')).toBeInTheDocument();
  });
});
