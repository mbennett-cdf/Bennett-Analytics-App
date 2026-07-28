import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ComponentType, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Asset360StateProvider } from '../context/Asset360StateProvider';
import type { CdmService } from '../services/CdmService';
import type { CdmActivity, CdmAsset, CdmFile, CdmTimeSeries, DataPoint } from '../services/types';

import {
  Asset360ViewModelContext,
  SEARCH_DEBOUNCE_MS,
  useAsset360ViewModel,
} from './useAsset360ViewModel';

const PUMP: CdmAsset = {
  space: 's',
  externalId: 'PUMP-101',
  name: 'PUMP-101',
  description: 'Main pump',
  tags: ['pump'],
  parent: null,
  root: null,
  path: [],
};

const TS: CdmTimeSeries = {
  space: 's',
  externalId: 'TS-001',
  name: 'Pressure',
  description: '',
  unit: 'bar',
  type: 'numeric',
};

const ACTIVITY: CdmActivity = {
  space: 's',
  externalId: 'WO-001',
  name: 'Inspection',
  description: 'Annual inspection',
  startTime: '2026-06-01T08:00:00Z',
  endTime: '2026-06-01T12:00:00Z',
  scheduledStartTime: null,
  scheduledEndTime: null,
};

const FILE: CdmFile = {
  space: 's',
  externalId: 'FILE-001',
  internalId: null,
  name: 'P&ID Diagram',
  description: null,
  mimeType: 'application/pdf',
  isUploaded: true,
  uploadedTime: '2026-05-01T10:00:00Z',
  category: 'piping-diagram',
  directory: '/engineering',
};

const DP: DataPoint = { timestamp: 1000000, value: 42 };

function makeMockService(overrides: Partial<CdmService> = {}): CdmService {
  return {
    searchAssets: vi.fn(() => Promise.resolve([PUMP])),
    getAsset: vi.fn(() => Promise.resolve(PUMP)),
    listTimeSeriesForAsset: vi.fn(() => Promise.resolve([TS])),
    getDatapoints: vi.fn(() => Promise.resolve([DP])),
    listActivitiesForAsset: vi.fn(() => Promise.resolve([ACTIVITY])),
    listFilesForAsset: vi.fn(() => Promise.resolve([FILE])),
    ...overrides,
  };
}

function makeWrapper(
  service: CdmService,
  initialState?: string
): ComponentType<{ children: ReactNode }> {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const deps = { useCdmService: () => service };
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <Asset360StateProvider initialState={initialState}>
        <Asset360ViewModelContext.Provider value={deps}>
          {children}
        </Asset360ViewModelContext.Provider>
      </Asset360StateProvider>
    </QueryClientProvider>
  );
}

describe('useAsset360ViewModel', () => {
  let service: CdmService;

  beforeEach(() => {
    service = makeMockService();
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function flushSearchDebounce() {
    await act(async () => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    });
  }

  it('returns empty search results when query is blank', () => {
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });
    expect(result.current.searchResults).toEqual([]);
    expect(result.current.isSearching).toBe(false);
  });

  it('searches assets only after debounce settles', async () => {
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.setQuery('pump'));
    expect(service.searchAssets).not.toHaveBeenCalled();

    await flushSearchDebounce();
    await waitFor(() => expect(result.current.isSearching).toBe(false));
    expect(service.searchAssets).toHaveBeenCalledTimes(1);
    expect(service.searchAssets).toHaveBeenCalledWith('pump');
    expect(result.current.searchResults).toEqual([PUMP]);
  });

  it('coalesces rapid keystrokes into a single search', async () => {
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.setQuery('p'));
    act(() => result.current.setQuery('pu'));
    act(() => result.current.setQuery('pump'));
    expect(service.searchAssets).not.toHaveBeenCalled();

    await flushSearchDebounce();
    await waitFor(() => expect(result.current.searchResults).toEqual([PUMP]));
    expect(service.searchAssets).toHaveBeenCalledTimes(1);
    expect(service.searchAssets).toHaveBeenCalledWith('pump');
  });

  it('surfaces a search error', async () => {
    service = makeMockService({ searchAssets: vi.fn(() => Promise.reject(new Error('Search failed'))) });
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.setQuery('pump'));
    await flushSearchDebounce();

    await waitFor(() => expect(result.current.searchError).toMatch(/Search failed/));
  });

  it('loads asset detail when an asset is selected', async () => {
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.selectAsset({ space: 's', externalId: 'PUMP-101' }));

    await waitFor(() => expect(result.current.isLoadingAsset).toBe(false));
    expect(result.current.asset).toEqual(PUMP);
    expect(service.getAsset).toHaveBeenCalledWith({ space: 's', externalId: 'PUMP-101' });
  });

  it('loads time series for the selected asset', async () => {
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.selectAsset({ space: 's', externalId: 'PUMP-101' }));

    await waitFor(() => expect(result.current.isLoadingTimeSeries).toBe(false));
    expect(result.current.timeSeries).toEqual([TS]);
  });

  it('does not auto-select a time series when an asset is selected', async () => {
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.selectAsset({ space: 's', externalId: 'PUMP-101' }));

    await waitFor(() => expect(result.current.timeSeries).toEqual([TS]));
    expect(result.current.activeTimeSeries).toBeNull();
  });

  it('loads datapoints after the user selects a time series', async () => {
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.selectAsset({ space: 's', externalId: 'PUMP-101' }));
    await waitFor(() => expect(result.current.timeSeries).toEqual([TS]));

    act(() => result.current.selectTimeSeries({ space: 's', externalId: 'TS-001' }));

    await waitFor(() => expect(result.current.datapoints).toEqual([DP]));
  });

  it('loads activities for the selected asset', async () => {
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.selectAsset({ space: 's', externalId: 'PUMP-101' }));

    await waitFor(() => expect(result.current.isLoadingActivities).toBe(false));
    expect(result.current.activities).toEqual([ACTIVITY]);
  });

  it('restores state from initial host state', async () => {
    const initial = JSON.stringify({
      query: 'pump',
      selectedAsset: { space: 's', externalId: 'PUMP-101' },
      activeDataTab: 'activities',
      activeTimeSeries: null,
      selectedFile: null,
    });
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service, initial) });

    expect(result.current.query).toBe('pump');
    expect(result.current.selectedAsset).toEqual({ space: 's', externalId: 'PUMP-101' });
    expect(result.current.activeDataTab).toBe('activities');
  });

  it('loads files for the selected asset', async () => {
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.selectAsset({ space: 's', externalId: 'PUMP-101' }));

    await waitFor(() => expect(result.current.isLoadingFiles).toBe(false));
    expect(result.current.files).toEqual([FILE]);
  });

  it('surfaces a file loading error', async () => {
    service = makeMockService({ listFilesForAsset: vi.fn(() => Promise.reject(new Error('Files failed'))) });
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.selectAsset({ space: 's', externalId: 'PUMP-101' }));

    await waitFor(() => expect(result.current.filesError).toMatch(/Files failed/));
  });

  it('selectFile updates selectedFile in state', async () => {
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.selectFile({ space: 's', externalId: 'FILE-001' }));

    expect(result.current.selectedFile).toEqual({ space: 's', externalId: 'FILE-001' });
    expect(result.current.activeDataTab).toBe('documents');
  });

  it('selectedFile resets to null when a new asset is selected', async () => {
    const { result } = renderHook(() => useAsset360ViewModel(), { wrapper: makeWrapper(service) });

    act(() => result.current.selectFile({ space: 's', externalId: 'FILE-001' }));
    act(() => result.current.selectAsset({ space: 's', externalId: 'PUMP-101' }));

    expect(result.current.selectedFile).toBeNull();
  });
});
