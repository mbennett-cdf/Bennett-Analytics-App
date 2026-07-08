import type { HostAppAPI } from '@cognite/app-sdk';
import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

const HostApiContext = createContext<HostAppAPI | null>(null);

export function HostApiProvider({ api, children }: { api: HostAppAPI | null; children: ReactNode }) {
  return <HostApiContext.Provider value={api}>{children}</HostApiContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useHostApi(): HostAppAPI | null {
  return useContext(HostApiContext);
}
