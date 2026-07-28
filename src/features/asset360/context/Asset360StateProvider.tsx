import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { NodeRef } from '../services/types';

export type Asset360DataTab = 'time-series' | 'activities' | 'documents';

export interface Asset360State {
  query: string;
  selectedAsset: NodeRef | null;
  activeDataTab: Asset360DataTab;
  activeTimeSeries: NodeRef | null;
  selectedFile: NodeRef | null;
}

const DEFAULT_STATE: Asset360State = {
  query: '',
  selectedAsset: null,
  activeDataTab: 'time-series',
  activeTimeSeries: null,
  selectedFile: null,
};

function isDataTab(v: unknown): v is Asset360DataTab {
  return v === 'time-series' || v === 'activities' || v === 'documents';
}

type SetAsset360State = Asset360State | ((prev: Asset360State) => Asset360State);

interface Asset360StateContextValue {
  state: Asset360State;
  setState: (next: SetAsset360State) => void;
}

const Asset360StateContext = createContext<Asset360StateContextValue | null>(null);

function parseState(raw: string | undefined): Asset360State {
  if (!raw) return DEFAULT_STATE;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_STATE;
    const p = parsed as Record<string, unknown>;
    const selectedFile = isNodeRef(p.selectedFile) ? p.selectedFile : null;
    const activeDataTab = isDataTab(p.activeDataTab) ? p.activeDataTab : 'time-series';
    return {
      query: typeof p.query === 'string' ? p.query : '',
      selectedAsset: isNodeRef(p.selectedAsset) ? p.selectedAsset : null,
      activeDataTab: selectedFile !== null ? 'documents' : activeDataTab,
      activeTimeSeries: isNodeRef(p.activeTimeSeries) ? p.activeTimeSeries : null,
      selectedFile,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function hostPayload(state: Asset360State): string {
  return JSON.stringify({
    query: '',
    selectedAsset: state.selectedAsset,
    activeDataTab: state.activeDataTab,
    activeTimeSeries: state.activeTimeSeries,
    selectedFile: state.selectedFile,
  });
}

function hostFieldsChanged(prev: Asset360State, next: Asset360State): boolean {
  return (
    prev.selectedAsset?.space !== next.selectedAsset?.space ||
    prev.selectedAsset?.externalId !== next.selectedAsset?.externalId ||
    prev.activeDataTab !== next.activeDataTab ||
    prev.activeTimeSeries?.space !== next.activeTimeSeries?.space ||
    prev.activeTimeSeries?.externalId !== next.activeTimeSeries?.externalId ||
    prev.selectedFile?.space !== next.selectedFile?.space ||
    prev.selectedFile?.externalId !== next.selectedFile?.externalId
  );
}

function isNodeRef(v: unknown): v is NodeRef {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as Record<string, unknown>).space === 'string' &&
    typeof (v as Record<string, unknown>).externalId === 'string'
  );
}

interface Asset360StateProviderProps {
  initialState?: string;
  onStateChange?: (json: string) => void;
  children: ReactNode;
}

export function Asset360StateProvider({ initialState, onStateChange, children }: Asset360StateProviderProps) {
  const [state, setLocalState] = useState<Asset360State>(() => parseState(initialState));
  const seededRef = useRef(initialState !== undefined);

  useEffect(() => {
    if (!seededRef.current && initialState !== undefined) {
      seededRef.current = true;
      setLocalState(parseState(initialState));
    }
  }, [initialState]);

  const setState = useCallback(
    (next: SetAsset360State) => {
      seededRef.current = true;
      setLocalState((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        if (hostFieldsChanged(prev, resolved)) {
          onStateChange?.(hostPayload(resolved));
        }
        return resolved;
      });
    },
    [onStateChange]
  );

  return <Asset360StateContext.Provider value={{ state, setState }}>{children}</Asset360StateContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAsset360State(): Asset360StateContextValue {
  const ctx = useContext(Asset360StateContext);
  if (!ctx) throw new Error('useAsset360State must be used inside Asset360StateProvider');
  return ctx;
}
