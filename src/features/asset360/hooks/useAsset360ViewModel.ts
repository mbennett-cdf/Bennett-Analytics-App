import type { CogniteClient } from '@cognite/sdk';
import { useQuery } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect } from 'react';

import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { formatErrorMessage } from '../../../ui/formatErrorMessage';
import { useAsset360State, type Asset360DataTab } from '../context/Asset360StateProvider';
import { CdmApiService } from '../services/CdmApiService';
import type { CdmService } from '../services/CdmService';
import type { CdmAsset, CdmFile, CdmTimeSeries, CdmActivity, DataPoint, NodeRef } from '../services/types';

export interface Asset360ViewModel {
  query: string;
  setQuery: (q: string) => void;
  selectAssetFromSearch: (asset: { space: string; externalId: string }) => void;

  searchResults: CdmAsset[];
  isSearching: boolean;
  searchError: string | null;

  selectedAsset: NodeRef | null;
  selectAsset: (ref: NodeRef | null) => void;
  asset: CdmAsset | null;
  isLoadingAsset: boolean;
  assetError: string | null;

  timeSeries: CdmTimeSeries[];
  isLoadingTimeSeries: boolean;
  timeSeriesError: string | null;

  activeTimeSeries: NodeRef | null;
  selectTimeSeries: (ref: NodeRef | null) => void;
  activeDataTab: Asset360DataTab;
  setActiveDataTab: (tab: Asset360DataTab) => void;
  datapoints: DataPoint[];
  isLoadingDatapoints: boolean;
  datapointsError: string | null;

  activities: CdmActivity[];
  isLoadingActivities: boolean;
  activitiesError: string | null;

  files: CdmFile[];
  isLoadingFiles: boolean;
  filesError: string | null;
  selectedFile: NodeRef | null;
  selectFile: (ref: NodeRef | null) => void;
}

type ViewModelDeps = { useCdmService: () => CdmService };

const defaultDeps: ViewModelDeps = {
  useCdmService: () => {
    throw new Error('useCdmService not configured — wrap with Asset360ViewModelContext.Provider');
  },
};

export const Asset360ViewModelContext = createContext<ViewModelDeps>(defaultDeps);

const DATAPOINTS_WINDOW = '7d-ago';
export const SEARCH_DEBOUNCE_MS = 300;

export function useAsset360ViewModel(): Asset360ViewModel {
  const { useCdmService } = useContext(Asset360ViewModelContext);
  const service = useCdmService();
  const { state, setState } = useAsset360State();
  const { query, selectedAsset, activeDataTab, activeTimeSeries, selectedFile } = state;

  const setQuery = useCallback(
    (q: string) =>
      setState((prev) => ({
        ...prev,
        query: q,
        selectedAsset: null,
        activeDataTab: 'time-series',
        activeTimeSeries: null,
        selectedFile: null,
      })),
    [setState]
  );

  const selectAssetFromSearch = useCallback(
    (ref: NodeRef) =>
      setState({
        query: '',
        selectedAsset: ref,
        activeDataTab: 'time-series',
        activeTimeSeries: null,
        selectedFile: null,
      }),
    [setState]
  );

  const selectAsset = useCallback(
    (ref: NodeRef | null) =>
      setState((prev) => ({
        ...prev,
        selectedAsset: ref,
        activeDataTab: 'time-series',
        activeTimeSeries: null,
        selectedFile: null,
      })),
    [setState]
  );

  const selectTimeSeries = useCallback(
    (ref: NodeRef | null) => setState((prev) => ({ ...prev, activeTimeSeries: ref })),
    [setState]
  );

  const selectFile = useCallback(
    (ref: NodeRef | null) =>
      setState((prev) => ({
        ...prev,
        selectedFile: ref,
        activeDataTab: ref !== null ? 'documents' : prev.activeDataTab,
      })),
    [setState]
  );

  const setActiveDataTab = useCallback(
    (tab: Asset360DataTab) => setState((prev) => ({ ...prev, activeDataTab: tab })),
    [setState]
  );

  const trimmedQuery = query.trim();
  const debouncedQuery = useDebouncedValue(trimmedQuery, SEARCH_DEBOUNCE_MS);
  const searchKey = debouncedQuery.length > 0 ? debouncedQuery : null;
  const isDebouncingSearch = trimmedQuery.length > 0 && trimmedQuery !== debouncedQuery;

  const searchQuery = useQuery({
    queryKey: ['cdm', 'search', searchKey],
    queryFn: () => service.searchAssets(searchKey!),
    enabled: searchKey !== null,
  });

  const assetFromSearch =
    selectedAsset === null
      ? undefined
      : searchQuery.data?.find(
          (asset) =>
            asset.space === selectedAsset.space && asset.externalId === selectedAsset.externalId,
        );

  const assetQuery = useQuery({
    queryKey: ['cdm', 'asset', selectedAsset?.space, selectedAsset?.externalId],
    queryFn: () => service.getAsset(selectedAsset!),
    enabled: selectedAsset !== null,
    placeholderData: assetFromSearch,
  });

  const tsQuery = useQuery({
    queryKey: ['cdm', 'timeSeries', selectedAsset?.space, selectedAsset?.externalId],
    queryFn: () => service.listTimeSeriesForAsset(selectedAsset!),
    enabled: selectedAsset !== null,
  });

  useEffect(() => {
    const series = tsQuery.data;
    if (!series?.length || activeTimeSeries === null) return;

    const activeStillValid = series.some(
      (ts) => ts.space === activeTimeSeries.space && ts.externalId === activeTimeSeries.externalId,
    );
    if (activeStillValid) return;

    setState((prev) => ({ ...prev, activeTimeSeries: null }));
  }, [tsQuery.data, activeTimeSeries, setState]);

  const dpQuery = useQuery({
    queryKey: ['cdm', 'datapoints', activeTimeSeries?.space, activeTimeSeries?.externalId],
    queryFn: () => service.getDatapoints(activeTimeSeries!, DATAPOINTS_WINDOW, 'now'),
    enabled: activeTimeSeries !== null,
  });

  const actQuery = useQuery({
    queryKey: ['cdm', 'activities', selectedAsset?.space, selectedAsset?.externalId],
    queryFn: () => service.listActivitiesForAsset(selectedAsset!),
    enabled: selectedAsset !== null,
  });

  const fileQuery = useQuery({
    queryKey: ['cdm', 'files', selectedAsset?.space, selectedAsset?.externalId],
    queryFn: () => service.listFilesForAsset(selectedAsset!),
    enabled: selectedAsset !== null,
  });

  return {
    query,
    setQuery,
    selectAssetFromSearch,

    searchResults: searchQuery.data ?? [],
    isSearching: isDebouncingSearch || searchQuery.isFetching,
    searchError: searchQuery.error ? formatErrorMessage(searchQuery.error) : null,

    selectedAsset,
    selectAsset,
    asset: assetQuery.data ?? null,
    isLoadingAsset: assetQuery.isLoading,
    assetError: assetQuery.error ? String(assetQuery.error) : null,

    timeSeries: tsQuery.data ?? [],
    isLoadingTimeSeries: tsQuery.isFetching,
    timeSeriesError: tsQuery.error ? String(tsQuery.error) : null,

    activeTimeSeries,
    selectTimeSeries,
    activeDataTab,
    setActiveDataTab,
    datapoints: dpQuery.data ?? [],
    isLoadingDatapoints: dpQuery.isFetching,
    datapointsError: dpQuery.error ? String(dpQuery.error) : null,

    activities: actQuery.data ?? [],
    isLoadingActivities: actQuery.isFetching,
    activitiesError: actQuery.error ? String(actQuery.error) : null,

    files: fileQuery.data ?? [],
    isLoadingFiles: fileQuery.isFetching,
    filesError: fileQuery.error ? String(fileQuery.error) : null,
    selectedFile,
    selectFile,
  };
}

export function makeDefaultViewModelDeps(client: CogniteClient): ViewModelDeps {
  const service = new CdmApiService(client);
  return { useCdmService: () => service };
}
