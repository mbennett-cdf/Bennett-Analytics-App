import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';

import type { CdmTimeSeries, DataPoint, NodeRef } from '../services/types';

import { TimeSeriesChartLoadError, TimeSeriesPanel } from './TimeSeriesPanel';

const TS1: CdmTimeSeries = {
  space: 's',
  externalId: 'TEMP-01',
  name: 'Temperature',
  description: null,
  unit: '°C',
  type: 'numeric',
};

const TS2: CdmTimeSeries = {
  space: 's',
  externalId: 'PRESS-01',
  name: 'Pressure',
  description: null,
  unit: 'bar',
  type: 'numeric',
};

const ACTIVE_REF: NodeRef = { space: 's', externalId: 'TEMP-01' };
const DATAPOINTS: DataPoint[] = [
  { timestamp: new Date('2024-01-01T00:00:00Z').getTime(), value: 50 },
  { timestamp: new Date('2024-01-01T01:00:00Z').getTime(), value: 55 },
];

function renderPanel(props: Partial<Parameters<typeof TimeSeriesPanel>[0]> = {}) {
  const defaults: Parameters<typeof TimeSeriesPanel>[0] = {
    timeSeries: [TS1, TS2],
    isLoadingList: false,
    listError: null,
    activeRef: null,
    onSelect: vi.fn(),
    datapoints: [],
    isLoadingDatapoints: false,
    datapointsError: null,
  };
  return render(<TimeSeriesPanel {...defaults} {...props} />);
}

describe('TimeSeriesPanel', () => {
  it('renders time series rows in a table', () => {
    renderPanel();
    expect(screen.getByText('Temperature')).toBeInTheDocument();
    expect(screen.getByText('Pressure')).toBeInTheDocument();
  });

  it('renders unit and type columns', () => {
    renderPanel();
    expect(screen.getByText('°C')).toBeInTheDocument();
    expect(screen.getByText('bar')).toBeInTheDocument();
    expect(screen.getAllByText('Numeric')).toHaveLength(2);
  });

  it('calls onSelect when a row is clicked', async () => {
    const onSelect = vi.fn();
    renderPanel({ onSelect });
    await userEvent.click(screen.getByText('Temperature'));
    expect(onSelect).toHaveBeenCalledWith({ space: 's', externalId: 'TEMP-01' });
  });

  it('switches active row when another row is clicked', async () => {
    const onSelect = vi.fn();
    renderPanel({ activeRef: ACTIVE_REF, onSelect });
    await userEvent.click(screen.getByText('Pressure'));
    expect(onSelect).toHaveBeenCalledWith({ space: 's', externalId: 'PRESS-01' });
  });

  it('loads the chart when active ref is set and datapoints provided', async () => {
    renderPanel({ activeRef: ACTIVE_REF, datapoints: DATAPOINTS });

    await waitFor(() => expect(screen.getByLabelText('Time series chart')).toBeInTheDocument());
  });

  it('renders the preview above the list', () => {
    renderPanel({ activeRef: ACTIVE_REF, datapoints: DATAPOINTS });

    const preview = screen.getByLabelText('Time series preview');
    const list = screen.getByLabelText('Time series list');
    expect(preview.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('reserves the preview area with a prompt before a series is selected', () => {
    renderPanel();

    expect(screen.getByLabelText('Time series preview')).toBeInTheDocument();
    expect(screen.getByText(/select a time series/i)).toBeInTheDocument();
  });

  it('names the selected series in the preview', () => {
    renderPanel({ activeRef: ACTIVE_REF, datapoints: DATAPOINTS });

    expect(screen.getByRole('heading', { name: 'Temperature' })).toBeInTheDocument();
  });

  it('scrolls the list within a bounded height so the preview stays in view', () => {
    renderPanel();

    const list = screen.getByLabelText('Time series list');
    expect(list.className).toContain('overflow-y-auto');
    expect(list.className).toMatch(/max-h-/);
  });

  it('renders shimmer skeleton while loading', () => {
    const { container } = renderPanel({ isLoadingList: true, timeSeries: [] });
    expect(container.firstChild).toBeInTheDocument();
  });

  it('shows error message on list error', () => {
    renderPanel({ listError: 'Failed to load', timeSeries: [] });
    expect(screen.getByText('Failed to load')).toBeInTheDocument();
  });

  it('shows empty state when no time series', () => {
    renderPanel({ timeSeries: [] });
    expect(screen.getByText(/no time series/i)).toBeInTheDocument();
  });

  it('explains when the chart cannot be loaded', () => {
    render(<TimeSeriesChartLoadError />);

    expect(screen.getByText('Unable to load the time-series chart.')).toBeInTheDocument();
  });
});
