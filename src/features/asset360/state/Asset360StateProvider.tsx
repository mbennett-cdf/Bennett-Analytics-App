import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { NodeRef } from '../services/types';

export interface Asset360State {
  query: string;
  selectedAsset: NodeRef | null;
  activeTimeSeries: NodeRef | null;
  selectedFile: NodeRef | null;
}

const DEFAULT_STATE: Asset360State = {
  query: '',
  selectedAsset: null,
  activeTimeSeries: null,
  selectedFile: null,
};

interface Asset360StateContextValue {
  state: Asset360State;
  setState: (next: Asset360State) => void;
}

const Asset360StateContext = createContext<Asset360StateContextValue | null>(null);

function parseState(raw: string | undefined): Asset360State {
  if (!raw) return DEFAULT_STATE;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_STATE;
    const p = parsed as Record<string, unknown>;
    return {
      query: typeof p.query === 'string' ? p.query : '',
      selectedAsset: isNodeRef(p.selectedAsset) ? p.selectedAsset : null,
      activeTimeSeries: isNodeRef(p.activeTimeSeries) ? p.activeTimeSeries : null,
      selectedFile: isNodeRef(p.selectedFile) ? p.selectedFile : null,
    };
  } catch {
    return DEFAULT_STATE;
  }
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
    (next: Asset360State) => {
      seededRef.current = true;
      setLocalState(next);
      onStateChange?.(JSON.stringify(next));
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
