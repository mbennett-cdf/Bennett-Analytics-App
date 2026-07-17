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
});
