import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Asset360State } from './Asset360StateProvider';
import { Asset360StateProvider, useAsset360State } from './Asset360StateProvider';

const SEEDED: Asset360State = {
  query: 'pump',
  selectedAsset: { space: 'my-space', externalId: 'PUMP-101' },
  activeDataTab: 'time-series',
  activeTimeSeries: null,
  selectedFile: null,
};

describe(Asset360StateProvider.name, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('async initialState rehydration', () => {
    it('rehydrates when initialState changes from undefined to valid JSON', async () => {
      const { rerender } = render(
        <Asset360StateProvider initialState={undefined}>
          <StateInspector />
        </Asset360StateProvider>
      );

      expect(screen.getByTestId('query').textContent).toBe('');
      expect(screen.getByTestId('selectedAsset').textContent).toBe('');

      rerender(
        <Asset360StateProvider initialState={JSON.stringify(SEEDED)}>
          <StateInspector />
        </Asset360StateProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('query').textContent).toBe('pump');
        expect(screen.getByTestId('selectedAsset').textContent).toBe('PUMP-101');
      });
    });

    it('seeds from initialState when it is provided at mount time', () => {
      render(
        <Asset360StateProvider initialState={JSON.stringify(SEEDED)}>
          <StateInspector />
        </Asset360StateProvider>
      );

      expect(screen.getByTestId('query').textContent).toBe('pump');
    });

    it('does not apply initialState a second time after first seed', async () => {
      const { rerender } = render(
        <Asset360StateProvider initialState={undefined}>
          <StateInspector />
        </Asset360StateProvider>
      );

      rerender(
        <Asset360StateProvider initialState={JSON.stringify(SEEDED)}>
          <StateInspector />
        </Asset360StateProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('query').textContent).toBe('pump');
      });

      const second: Asset360State = { ...SEEDED, query: 'compressor' };
      rerender(
        <Asset360StateProvider initialState={JSON.stringify(second)}>
          <StateInspector />
        </Asset360StateProvider>
      );

      expect(screen.getByTestId('query').textContent).toBe('pump');
    });

    it('preserves user state when initialState arrives after an update', () => {
      const { rerender } = render(
        <Asset360StateProvider initialState={undefined}>
          <StateInspector />
          <UpdateButton />
        </Asset360StateProvider>
      );

      act(() => {
        screen.getByRole('button', { name: 'update' }).click();
      });

      rerender(
        <Asset360StateProvider initialState={JSON.stringify(SEEDED)}>
          <StateInspector />
          <UpdateButton />
        </Asset360StateProvider>
      );

      expect(screen.getByTestId('query').textContent).toBe('fan');
    });
  });

  describe('useAsset360State', () => {
    it('throws when used outside provider', () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);

      expect(() => render(<StateInspector />)).toThrow(
        'useAsset360State must be used inside Asset360StateProvider'
      );
    });
  });

  describe('state updates', () => {
    it('does not call onStateChange for query-only updates', () => {
      const onStateChange = vi.fn();

      render(
        <Asset360StateProvider onStateChange={onStateChange}>
          <UpdateButton />
        </Asset360StateProvider>
      );

      act(() => {
        screen.getByRole('button', { name: 'update' }).click();
      });

      expect(onStateChange).not.toHaveBeenCalled();
    });

    it('calls onStateChange when host-synced fields change', () => {
      const onStateChange = vi.fn();

      render(
        <Asset360StateProvider onStateChange={onStateChange}>
          <SelectAssetButton />
        </Asset360StateProvider>
      );

      act(() => {
        screen.getByRole('button', { name: 'select-asset' }).click();
      });

      expect(onStateChange).toHaveBeenCalledWith(
        JSON.stringify({
          query: '',
          selectedAsset: { space: 'my-space', externalId: 'PUMP-101' },
          activeDataTab: 'time-series',
          activeTimeSeries: null,
          selectedFile: null,
        })
      );
    });
  });
});

function StateInspector() {
  const { state } = useAsset360State();
  return (
    <>
      <span data-testid="query">{state.query}</span>
      <span data-testid="selectedAsset">{state.selectedAsset?.externalId ?? ''}</span>
    </>
  );
}

function UpdateButton() {
  const { setState } = useAsset360State();
  return (
    <button
      onClick={() =>
        setState({ query: 'fan', selectedAsset: null, activeDataTab: 'time-series', activeTimeSeries: null, selectedFile: null })
      }
    >
      update
    </button>
  );
}

function SelectAssetButton() {
  const { setState } = useAsset360State();
  return (
    <button
      onClick={() =>
        setState({
          query: '',
          selectedAsset: { space: 'my-space', externalId: 'PUMP-101' },
          activeDataTab: 'time-series',
          activeTimeSeries: null,
          selectedFile: null,
        })
      }
    >
      select-asset
    </button>
  );
}
