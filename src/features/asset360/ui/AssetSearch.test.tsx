import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';

import type { CdmAsset } from '../services/types';

import { AssetSearch } from './AssetSearch';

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

const DUPLICATE_A: CdmAsset = {
  space: 'sap',
  externalId: 'PUMP-101',
  name: 'Feed Pump',
  description: 'Main pump',
  tags: [],
  parent: { space: 'sap', externalId: 'SKID-3' },
  root: { space: 'sap', externalId: 'Stavanger' },
  path: [],
};

const DUPLICATE_B: CdmAsset = {
  space: 'sap',
  externalId: 'PUMP-205',
  name: 'Feed Pump',
  description: 'Main pump',
  tags: [],
  parent: { space: 'sap', externalId: 'SKID-7' },
  root: { space: 'sap', externalId: 'Bergen' },
  path: [],
};

function renderSearch(props: Partial<Parameters<typeof AssetSearch>[0]> = {}) {
  const defaults = {
    query: '',
    onQueryChange: vi.fn(),
    results: [],
    isSearching: false,
    error: null,
    onSelect: vi.fn(),
  };
  return render(<AssetSearch {...defaults} {...props} />);
}

describe('AssetSearch', () => {
  it('renders the search input with combobox role', () => {
    renderSearch();
    expect(screen.getByRole('combobox')).toBeInTheDocument();
  });

  it('shows visible label', () => {
    renderSearch();
    expect(screen.getByText('Find equipment')).toBeInTheDocument();
  });

  it('shows the results listbox when query is non-empty', () => {
    renderSearch({ query: 'pump', results: [] });
    expect(screen.getByRole('listbox', { name: 'Asset search results' })).toBeVisible();
    expect(screen.getByText(/no assets found/i)).toBeVisible();
  });

  it('opens the dropdown when the user types', async () => {
    const onQueryChange = vi.fn();
    renderSearch({ onQueryChange });
    await userEvent.type(screen.getByRole('combobox'), 'p');
    expect(onQueryChange).toHaveBeenCalled();
  });

  it('shows no results message when query is set but results are empty', () => {
    renderSearch({ query: 'xyz', results: [] });
    expect(screen.getByText(/no assets found/i)).toBeInTheDocument();
  });

  it('shows result items when results are present', () => {
    renderSearch({ query: 'pump', results: [PUMP] });
    expect(screen.getByText('PUMP-101')).toBeInTheDocument();
    expect(screen.getByText('Main pump')).toBeInTheDocument();
  });

  it('calls onSelect when a result is clicked', async () => {
    const onSelect = vi.fn();
    renderSearch({ query: 'pump', results: [PUMP], onSelect });
    await userEvent.click(screen.getByRole('option', { name: /PUMP-101/i }));
    expect(onSelect).toHaveBeenCalledWith(PUMP);
  });

  it('does not show results list when query is blank', () => {
    renderSearch({ query: '', results: [PUMP] });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('shows error message when error prop is set', () => {
    renderSearch({ query: 'pump', error: 'Network error' });
    expect(screen.getByText('Network error')).toBeInTheDocument();
  });

  it('shows result count', () => {
    renderSearch({ query: 'pump', results: [PUMP] });
    expect(screen.getByText(/1 result/)).toBeInTheDocument();
  });

  it('shows the external ID when it differs from the display name', () => {
    renderSearch({ query: 'feed', results: [DUPLICATE_A] });
    expect(screen.getByText('PUMP-101')).toBeInTheDocument();
  });

  it('omits the external ID when it matches the display name', () => {
    renderSearch({ query: 'pump', results: [PUMP] });
    expect(screen.getAllByText('PUMP-101')).toHaveLength(1);
  });

  it('shows root and parent context for each result', () => {
    renderSearch({ query: 'feed', results: [DUPLICATE_A] });
    expect(screen.getByText(/Stavanger/)).toBeInTheDocument();
    expect(screen.getByText(/SKID-3/)).toBeInTheDocument();
  });

  it('gives identically named results distinct accessible names', () => {
    renderSearch({ query: 'feed', results: [DUPLICATE_A, DUPLICATE_B] });

    expect(screen.getByRole('option', { name: /Stavanger/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Bergen/ })).toBeInTheDocument();
  });

  it('falls back to the space when no hierarchy context exists', () => {
    renderSearch({ query: 'pump', results: [{ ...PUMP, space: 'sap_migration' }] });
    expect(screen.getByText('sap_migration')).toBeInTheDocument();
  });
});
