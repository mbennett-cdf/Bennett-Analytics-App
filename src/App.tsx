import { connectToHostApp as connectToHostAppImpl } from '@cognite/app-sdk';
import type { HostAppAPI } from '@cognite/app-sdk';
import { CogniteSdkProvider, useCogniteSdk } from '@cognite/app-sdk/react';
import { Alert, AlertDescription, Card, CardContent, Loader, TooltipProvider } from '@cognite/aura/components';
import { Component, useEffect, useState } from 'react';
import type { ComponentProps, ComponentType, ReactNode } from 'react';

import { Asset360View as Asset360ViewImpl } from './features/asset360/components/Asset360View';
import { Asset360StateProvider } from './features/asset360/state/Asset360StateProvider';
import { Asset360ViewModelContext, makeDefaultViewModelDeps } from './features/asset360/useAsset360ViewModel';
import { HostApiProvider } from './host/HostApiContext';

type ErrorBoundaryProps = { children: ReactNode; fallback: ReactNode };
type ErrorBoundaryState = { hasError: boolean };

export class AppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const loadingFallback = (
  <main className="min-h-screen bg-muted/50 text-foreground">
    <section className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center p-4 sm:p-8">
      <div className="mx-auto w-full max-w-sm">
        <Card aria-label="Loading project" aria-live="polite">
          <CardContent>
            <div className="inline-flex items-center gap-3 text-muted-foreground">
              <Loader size={20} />
              <span>Loading project...</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  </main>
);

const errorFallback = (
  <main className="min-h-screen bg-muted/50 text-foreground">
    <section className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center p-4 sm:p-8">
      <div className="mx-auto w-full max-w-sm">
        <Alert>
          <AlertDescription>Failed to connect to Fusion host</AlertDescription>
        </Alert>
      </div>
    </section>
  </main>
);

type AppContentProps = {
  api: HostAppAPI | null;
  initialState?: string;
  Asset360ViewComponent: ComponentType;
};

function AppContent({ api, initialState, Asset360ViewComponent }: AppContentProps) {
  const client = useCogniteSdk();
  const vmDeps = makeDefaultViewModelDeps(client);

  function handleStateChange(json: string) {
    void api?.syncInternalState(json);
  }

  return (
    <HostApiProvider api={api}>
      <Asset360StateProvider initialState={initialState} onStateChange={handleStateChange}>
        <Asset360ViewModelContext.Provider value={vmDeps}>
          <Asset360ViewComponent />
        </Asset360ViewModelContext.Provider>
      </Asset360StateProvider>
    </HostApiProvider>
  );
}

type AppProps = {
  deps?: ComponentProps<typeof CogniteSdkProvider>['deps'];
  connectToHostApp?: typeof connectToHostAppImpl;
  Asset360ViewComponent?: ComponentType;
};

function App({
  deps,
  connectToHostApp = deps?.connectToHostApp ?? connectToHostAppImpl,
  Asset360ViewComponent = Asset360ViewImpl,
}: AppProps) {
  const [connection, setConnection] = useState<{ api: HostAppAPI; initialState?: string } | null>(null);
  const [connectionFailed, setConnectionFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve()
      .then(() => {
        if (!cancelled) setConnectionFailed(false);
        return connectToHostApp();
      })
      .then(
        (result) => {
          if (!cancelled) setConnection(result);
        },
        () => {
          if (!cancelled) setConnectionFailed(true);
        }
      );
    return () => {
      cancelled = true;
    };
  }, [connectToHostApp]);

  if (connectionFailed) return errorFallback;

  return (
    <AppErrorBoundary fallback={errorFallback}>
      <TooltipProvider>
        <CogniteSdkProvider loadingFallback={loadingFallback} errorFallback={errorFallback} deps={deps}>
          <AppContent
            api={connection?.api ?? null}
            initialState={connection?.initialState}
            Asset360ViewComponent={Asset360ViewComponent}
          />
        </CogniteSdkProvider>
      </TooltipProvider>
    </AppErrorBoundary>
  );
}

export default App;
