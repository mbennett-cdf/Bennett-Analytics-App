import {
  Card,
  CardContent,
  CardHeaderEnd,
  CardHeaderStart,
  CardHeader as AuraCardHeader,
  CardTitle,
  Count,
  Separator,
  TabsList,
  TabsPanel,
  TabsTrigger,
  Tabs,
} from '@cognite/aura/components';
import { lazy, Suspense } from 'react';

import { ErrorBoundary } from '../../../ui/ErrorBoundary';
import { useAsset360ViewModel } from '../hooks/useAsset360ViewModel';
import type { CdmAsset } from '../services/types';

import { ActivitiesPanel } from './ActivitiesPanel';
import { AssetOverview } from './AssetOverview';
import { AssetSearch } from './AssetSearch';
import { DocumentsPanel } from './DocumentsPanel';
import { TimeSeriesPanel } from './TimeSeriesPanel';

const FilePreviewDialog = lazy(async () => {
  const module = await import('./FilePreviewDialog');
  return { default: module.FilePreviewDialog };
});

export function DocumentPreviewLoadError({ onClose }: { onClose: () => void }) {
  return (
    <p className="p-4 text-sm text-destructive-foreground">
      Unable to load the document preview.{' '}
      <button type="button" className="underline" onClick={onClose}>
        Close
      </button>
    </p>
  );
}

export function Asset360View() {
  const vm = useAsset360ViewModel();

  function handleSelectAsset(asset: CdmAsset) {
    vm.selectAssetFromSearch({ space: asset.space, externalId: asset.externalId });
  }

  return (
    <main className="min-h-screen bg-alternate-background text-foreground">
      <section className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 p-4 sm:p-8">
        <header className="overflow-visible">
          <h1 className="mb-5 text-2xl font-semibold tracking-tight">Asset 360</h1>
          <AssetSearch
            query={vm.query}
            onQueryChange={vm.setQuery}
            results={vm.searchResults}
            isSearching={vm.isSearching}
            error={vm.searchError}
            onSelect={handleSelectAsset}
          />
        </header>

        {vm.selectedAsset && (
          <>
            <AssetOverview
              asset={vm.asset}
              isLoading={vm.isLoadingAsset}
              error={vm.assetError}
            />

            <Separator />

            <Card>
              <Tabs
                value={vm.activeDataTab}
                onValueChange={(tab) => {
                  if (tab === 'time-series' || tab === 'activities' || tab === 'documents') {
                    vm.setActiveDataTab(tab);
                  }
                }}
              >
                <AuraCardHeader>
                  <CardHeaderStart>
                    <CardTitle as="h3">Data</CardTitle>
                  </CardHeaderStart>
                  <CardHeaderEnd>
                    <TabsList>
                      <TabsTrigger value="time-series">
                        Time Series
                        {vm.timeSeries.length > 0 && (
                          <Count className="ml-1.5">{vm.timeSeries.length}</Count>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="activities">
                        Activities
                        {vm.activities.length > 0 && (
                          <Count className="ml-1.5">{vm.activities.length}</Count>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="documents">
                        Documents
                        {vm.files.length > 0 && (
                          <Count className="ml-1.5">{vm.files.length}</Count>
                        )}
                      </TabsTrigger>
                    </TabsList>
                  </CardHeaderEnd>
                </AuraCardHeader>
                <CardContent>
                  <TabsPanel value="time-series">
                    <TimeSeriesPanel
                      timeSeries={vm.timeSeries}
                      isLoadingList={vm.isLoadingTimeSeries}
                      listError={vm.timeSeriesError}
                      activeRef={vm.activeTimeSeries}
                      onSelect={vm.selectTimeSeries}
                      datapoints={vm.datapoints}
                      isLoadingDatapoints={vm.isLoadingDatapoints}
                      datapointsError={vm.datapointsError}
                    />
                  </TabsPanel>
                  <TabsPanel value="activities">
                    <ActivitiesPanel
                      activities={vm.activities}
                      isLoading={vm.isLoadingActivities}
                      error={vm.activitiesError}
                    />
                  </TabsPanel>
                  <TabsPanel value="documents">
                    <DocumentsPanel
                      files={vm.files}
                      isLoading={vm.isLoadingFiles}
                      error={vm.filesError}
                      onPreview={vm.selectFile}
                    />
                    {vm.selectedFile && (
                      <ErrorBoundary
                        fallback={<DocumentPreviewLoadError onClose={() => vm.selectFile(null)} />}
                      >
                        <Suspense
                          fallback={
                            <p className="p-4 text-sm text-muted-foreground" aria-live="polite">
                              Loading document preview…
                            </p>
                          }
                        >
                          <FilePreviewDialog
                            file={
                              vm.files.find(
                                (f) =>
                                  f.space === vm.selectedFile?.space &&
                                  f.externalId === vm.selectedFile?.externalId
                              ) ?? null
                            }
                            onClose={() => vm.selectFile(null)}
                          />
                        </Suspense>
                      </ErrorBoundary>
                    )}
                  </TabsPanel>
                </CardContent>
              </Tabs>
            </Card>
          </>
        )}
      </section>
    </main>
  );
}
