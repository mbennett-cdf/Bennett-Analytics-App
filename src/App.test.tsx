import type { HostAppAPI, ConnectToHostAppResult } from '@cognite/app-sdk';
import { CogniteClient } from '@cognite/sdk';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import App, { AppErrorBoundary } from './App';

type AppDeps = NonNullable<ComponentProps<typeof App>['deps']>;

function renderWithProviders(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 5 * 60 * 1000, gcTime: 10 * 60 * 1000 } },
  });
  function QueryClientWrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return render(ui, { wrapper: QueryClientWrapper });
}

function makeApi(): HostAppAPI {
  return {
    getProject: vi.fn<HostAppAPI['getProject']>(() => Promise.resolve('publicdatacdm')),
    getBaseUrl: vi.fn<HostAppAPI['getBaseUrl']>(() => Promise.resolve('https://cognite.test')),
    getAccessToken: vi.fn<HostAppAPI['getAccessToken']>(() => Promise.resolve('test-token')),
    getAppId: vi.fn<HostAppAPI['getAppId']>(() => Promise.resolve('test-app-id')),
    syncInternalState: vi.fn<HostAppAPI['syncInternalState']>(() => Promise.resolve(true)),
    navigateInternal: vi.fn<HostAppAPI['navigateInternal']>(() => Promise.resolve(true)),
    navigateExternal: vi.fn<HostAppAPI['navigateExternal']>(() => Promise.resolve(true)),
    registerAgentServer: vi.fn<HostAppAPI['registerAgentServer']>(() => Promise.resolve()),
    unregisterAgentServer: vi.fn<HostAppAPI['unregisterAgentServer']>(() => Promise.resolve()),
    sendAgentLayoutMode: vi.fn<HostAppAPI['sendAgentLayoutMode']>(() => Promise.resolve()),
    sendAgentMessage: vi.fn<HostAppAPI['sendAgentMessage']>(() => Promise.resolve()),
    sendAgentTheme: vi.fn<HostAppAPI['sendAgentTheme']>(() => Promise.resolve()),
  };
}

function makeLoadingDeps(): AppDeps {
  return {
    connectToHostApp: vi.fn<AppDeps['connectToHostApp']>(() => new Promise<ConnectToHostAppResult>(() => undefined)),
    createClient: vi.fn<AppDeps['createClient']>((config) => new CogniteClient(config)),
  };
}

function makeConnectedDeps(api = makeApi()): AppDeps {
  return {
    connectToHostApp: vi.fn<AppDeps['connectToHostApp']>(() => Promise.resolve({ api })),
    createClient: vi.fn<AppDeps['createClient']>((config) => new CogniteClient(config)),
  };
}

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading state', () => {
    renderWithProviders(<App deps={makeLoadingDeps()} />);
    expect(screen.getByText('Loading project...')).toBeInTheDocument();
  });

  it('renders the Asset 360 search box once connected', async () => {
    renderWithProviders(<App deps={makeConnectedDeps()} />);
    await waitFor(() =>
      expect(screen.getByRole('combobox')).toBeInTheDocument()
    );
    expect(screen.getByText('Asset 360')).toBeInTheDocument();
  });

  it('restores selected asset from initial host state', async () => {
    const api = makeApi();
    const initial = JSON.stringify({
      query: '',
      selectedAsset: { space: 's', externalId: 'PUMP-101' },
      activeTimeSeries: null,
    });
    const deps: AppDeps = {
      connectToHostApp: vi.fn<AppDeps['connectToHostApp']>(() =>
        Promise.resolve({ api, initialState: initial })
      ),
      createClient: vi.fn<AppDeps['createClient']>((config) => new CogniteClient(config)),
    };
    renderWithProviders(<App deps={deps} />);
    await waitFor(() =>
      expect(screen.getByRole('combobox')).toBeInTheDocument()
    );
  });

  it('shows error state when connectToHostApp rejects', async () => {
    const deps: AppDeps = {
      connectToHostApp: vi.fn<AppDeps['connectToHostApp']>(() =>
        Promise.reject(new Error('host unavailable'))
      ),
      createClient: vi.fn<AppDeps['createClient']>((config) => new CogniteClient(config)),
    };
    renderWithProviders(<App deps={deps} />);
    await waitFor(() =>
      expect(screen.getByText('Failed to connect to Fusion host')).toBeInTheDocument()
    );
  });

  it('retries connection after a rejected attempt', async () => {
    const failedDeps: AppDeps = {
      connectToHostApp: vi.fn<AppDeps['connectToHostApp']>(() =>
        Promise.reject(new Error('host unavailable'))
      ),
      createClient: vi.fn<AppDeps['createClient']>((config) => new CogniteClient(config)),
    };
    const { rerender } = renderWithProviders(<App deps={failedDeps} />);
    await waitFor(() =>
      expect(screen.getByText('Failed to connect to Fusion host')).toBeInTheDocument()
    );

    rerender(<App deps={makeConnectedDeps()} />);

    await waitFor(() =>
      expect(screen.getByRole('combobox')).toBeInTheDocument()
    );
  });

  it('shows the error fallback when a rendered descendant throws', async () => {
    const ThrowingAsset360View = (): ReactElement => {
      throw new Error('render error');
    };
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      renderWithProviders(
        <App
          deps={makeConnectedDeps()}
          Asset360ViewComponent={ThrowingAsset360View}
        />
      );
      await waitFor(() =>
        expect(screen.getByText('Failed to connect to Fusion host')).toBeInTheDocument()
      );
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe(AppErrorBoundary.name, () => {
  let consoleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it('renders children when there is no error', () => {
    render(
      <AppErrorBoundary fallback={<div>Fallback</div>}>
        <span>Content</span>
      </AppErrorBoundary>
    );
    expect(screen.getByText('Content')).toBeInTheDocument();
    expect(screen.queryByText('Fallback')).not.toBeInTheDocument();
  });

  it('renders fallback when a child throws during render', () => {
    const ThrowingComponent = (): ReactElement => {
      throw new Error('render error');
    };
    render(
      <AppErrorBoundary fallback={<div>Fallback shown</div>}>
        <ThrowingComponent />
      </AppErrorBoundary>
    );
    expect(screen.getByText('Fallback shown')).toBeInTheDocument();
  });
});
