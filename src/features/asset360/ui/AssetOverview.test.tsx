import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';

import type { CdmAsset } from '../services/types';

import { AssetOverview } from './AssetOverview';

const PUMP: CdmAsset = {
  space: 's',
  externalId: 'PUMP-101',
  name: 'Main Feed Pump',
  description: 'Primary feed pump for unit A',
  tags: ['pump', 'critical'],
  parent: { space: 's', externalId: 'AREA-01' },
  root: { space: 's', externalId: 'ROOT' },
  path: [
    { space: 's', externalId: 'ROOT' },
    { space: 's', externalId: 'AREA-01' },
    { space: 's', externalId: 'PUMP-101' },
  ],
};

describe('AssetOverview', () => {
  it('shows asset name', () => {
    render(<AssetOverview asset={PUMP} isLoading={false} error={null} />);
    expect(screen.getAllByText('Main Feed Pump').length).toBeGreaterThanOrEqual(1);
  });

  it('shows asset description', () => {
    render(<AssetOverview asset={PUMP} isLoading={false} error={null} />);
    expect(screen.getByText('Primary feed pump for unit A')).toBeInTheDocument();
  });

  it('renders tags as badges', () => {
    render(<AssetOverview asset={PUMP} isLoading={false} error={null} />);
    expect(screen.getByText('pump')).toBeInTheDocument();
    expect(screen.getByText('critical')).toBeInTheDocument();
  });

  it('renders hierarchy breadcrumb', () => {
    render(<AssetOverview asset={PUMP} isLoading={false} error={null} />);
    const nav = screen.getByRole('navigation', { name: /asset hierarchy/i });
    expect(nav).toBeInTheDocument();
    expect(nav).toHaveTextContent('ROOT');
    expect(nav).toHaveTextContent('AREA-01');
    expect(nav).toHaveTextContent('Main Feed Pump');
  });

  it('renders skeleton shimmer while loading', () => {
    const { container } = render(<AssetOverview asset={null} isLoading={true} error={null} />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('renders null when no asset and not loading', () => {
    const { container } = render(<AssetOverview asset={null} isLoading={false} error={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows error message', () => {
    render(<AssetOverview asset={null} isLoading={false} error="Failed to load" />);
    expect(screen.getByText('Failed to load')).toBeInTheDocument();
  });
});
