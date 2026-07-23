import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { Asset360StateProvider } from '../context/Asset360StateProvider';
import { Asset360ViewModelContext } from '../hooks/useAsset360ViewModel';
import type { CdmService } from '../services/CdmService';
import type { CdmAsset, CdmFile, CdmTimeSeries, CdmActivity } from '../services/types';

import { Asset360View, DocumentPreviewLoadError } from './Asset360View';

vi.mock('../../file-viewer', () => ({
  CogniteFileViewer: () => <div data-testid="file-viewer" />,
}));

vi.mock('@cognite/app-sdk/react', () => ({
  useCogniteSdk: () => ({}),
}));

const PUMP: CdmAsset = {
  space: 's', externalId: 'PUMP-101', name: 'PUMP-101', description: 'Main pump',
  tags: ['pump'], parent: null, root: null, path: [],
};

const TS: CdmTimeSeries = {
  space: 's', externalId: 'TS-001', name: 'Pressure', description: '', unit: 'bar', type: 'numeric',
};

const ACTIVITY: CdmActivity = {
  space: 's', externalId: 'WO-001', name: 'Bearing replacement', description: 'Annual',
  startTime: '2026-06-01T08:00:00Z', endTime: null, scheduledStartTime: null, scheduledEndTime: null,
};

const FILE: CdmFile = {
  space: 's', externalId: 'FILE-001', internalId: null, name: 'P&ID Diagram',
  description: null, mimeType: 'application/pdf', isUploaded: true,
  uploadedTime: '2026-05-01T10:00:00Z', category: 'piping-diagram', directory: '/engineering',
};

function makeWrapper(service: CdmService) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const deps = { useCdmService: () => service };
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <Asset360StateProvider>
        <Asset360ViewModelContext.Provider value={deps}>
          {children}
        </Asset360ViewModelContext.Provider>
      </Asset360StateProvider>
    </QueryClientProvider>
  );
}

describe('Asset360View integration', () => {
  let service: CdmService;

  beforeEach(() => {
    service = {
      searchAssets: vi.fn(() => Promise.resolve([PUMP])),
      getAsset: vi.fn(() => Promise.resolve(PUMP)),
      listTimeSeriesForAsset: vi.fn(() => Promise.resolve([TS])),
      getDatapoints: vi.fn(() => Promise.resolve([])),
      listActivitiesForAsset: vi.fn(() => Promise.resolve([ACTIVITY])),
      listFilesForAsset: vi.fn(() => Promise.resolve([FILE])),
    };
    vi.clearAllMocks();
  });

  it('renders the search box on load', () => {
    render(<Asset360View />, { wrapper: makeWrapper(service) });
    expect(screen.getByRole('combobox')).toBeInTheDocument();
  });

  it('P1: searching and selecting an asset shows the overview', async () => {
    render(<Asset360View />, { wrapper: makeWrapper(service) });

    await userEvent.type(screen.getByRole('combobox'), 'pump');

    await waitFor(() => expect(screen.getByRole('option')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('option'));

    await waitFor(() => expect(screen.getByText('Main pump')).toBeInTheDocument());
    expect(screen.getByText('pump')).toBeInTheDocument();
  });

  it('P2: time series panel is visible via the Time Series tab after asset selection', async () => {
    render(<Asset360View />, { wrapper: makeWrapper(service) });

    await userEvent.type(screen.getByRole('combobox'), 'pump');
    await waitFor(() => expect(screen.getByRole('option')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('option'));

    // Time Series tab is the default — Pressure should appear
    await waitFor(() => expect(screen.getByText('Pressure')).toBeInTheDocument());
  });

  it('P3: activities appear in the Activities tab', async () => {
    render(<Asset360View />, { wrapper: makeWrapper(service) });

    await userEvent.type(screen.getByRole('combobox'), 'pump');
    await waitFor(() => expect(screen.getByRole('option')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('option'));

    // Switch to Activities tab
    await waitFor(() => expect(screen.getByRole('tab', { name: /activities/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole('tab', { name: /activities/i }));

    await waitFor(() => expect(screen.getByText('Bearing replacement')).toBeInTheDocument());
  });

  it('keeps the Activities tab active after time series load', async () => {
    render(<Asset360View />, { wrapper: makeWrapper(service) });

    await userEvent.type(screen.getByRole('combobox'), 'pump');
    await waitFor(() => expect(screen.getByRole('option')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('option'));

    await userEvent.click(await screen.findByRole('tab', { name: /activities/i }));
    await waitFor(() => expect(screen.getByText('Bearing replacement')).toBeInTheDocument());

    await waitFor(() => expect(service.listTimeSeriesForAsset).toHaveBeenCalled());
    expect(screen.getByText('Bearing replacement')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /activities/i })).toHaveAttribute('aria-selected', 'true');
  });

  it('P4: Documents tab is visible and shows file row after asset selection', async () => {
    render(<Asset360View />, { wrapper: makeWrapper(service) });

    await userEvent.type(screen.getByRole('combobox'), 'pump');
    await waitFor(() => expect(screen.getByRole('option')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('option'));

    await waitFor(() => expect(screen.getByRole('tab', { name: /documents/i })).toBeInTheDocument());
    await userEvent.click(screen.getByRole('tab', { name: /documents/i }));

    await waitFor(() => expect(screen.getByText('P&ID Diagram')).toBeInTheDocument());
  });

  it('loads the document preview only after a user opens a file', async () => {
    render(<Asset360View />, { wrapper: makeWrapper(service) });

    await userEvent.type(screen.getByRole('combobox'), 'pump');
    await waitFor(() => expect(screen.getByRole('option')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('option'));
    await userEvent.click(await screen.findByRole('tab', { name: /documents/i }));
    await userEvent.click(await screen.findByRole('button', { name: 'Preview file' }));

    await waitFor(() => expect(screen.getByTestId('file-viewer')).toBeInTheDocument());
  });

  it('lets users close an unavailable document preview', async () => {
    const onClose = vi.fn();
    render(<DocumentPreviewLoadError onClose={onClose} />);

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledOnce();
  });
});
