import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';

import type { CdmActivity } from '../services/types';

import { ActivitiesPanel } from './ActivitiesPanel';

const ACTIVITY: CdmActivity = {
  space: 's',
  externalId: 'WO-001',
  name: 'Pump Inspection',
  description: 'Quarterly inspection',
  startTime: '2024-01-15T08:00:00Z',
  endTime: '2024-01-15T10:00:00Z',
  scheduledStartTime: null,
  scheduledEndTime: null,
};

describe('ActivitiesPanel', () => {
  it('renders activity row in table', () => {
    render(<ActivitiesPanel activities={[ACTIVITY]} isLoading={false} error={null} />);
    expect(screen.getByText('Pump Inspection')).toBeInTheDocument();
    expect(screen.getByText('Quarterly inspection')).toBeInTheDocument();
  });

  it('renders table header columns', () => {
    render(<ActivitiesPanel activities={[ACTIVITY]} isLoading={false} error={null} />);
    expect(screen.getByText('Work order')).toBeInTheDocument();
    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(screen.getByText('Start')).toBeInTheDocument();
    expect(screen.getByText('End')).toBeInTheDocument();
  });

  it('renders shimmer skeleton while loading', () => {
    const { container } = render(<ActivitiesPanel activities={[]} isLoading={true} error={null} />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('shows empty state when no activities', () => {
    render(<ActivitiesPanel activities={[]} isLoading={false} error={null} />);
    expect(screen.getByText(/no activities found/i)).toBeInTheDocument();
  });

  it('shows error message on error', () => {
    render(<ActivitiesPanel activities={[]} isLoading={false} error="Failed to load" />);
    expect(screen.getByText('Failed to load')).toBeInTheDocument();
  });

  it('renders multiple activities', () => {
    const a2: typeof ACTIVITY = { ...ACTIVITY, externalId: 'WO-002', name: 'Filter Change' };
    render(<ActivitiesPanel activities={[ACTIVITY, a2]} isLoading={false} error={null} />);
    expect(screen.getByText('Pump Inspection')).toBeInTheDocument();
    expect(screen.getByText('Filter Change')).toBeInTheDocument();
  });
});
