import type { HostAppAPI } from '@cognite/app-sdk';
import { render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { HostApiProvider, useHostApi } from './HostApiContext';

describe('HostApiContext', () => {
  it('provides null by default', () => {
    const { result } = renderHook(() => useHostApi(), {
      wrapper: ({ children }) => <HostApiProvider api={null}>{children}</HostApiProvider>,
    });
    expect(result.current).toBeNull();
  });

  it('exposes the host api to children', () => {
    const api = { getProject: vi.fn() } as Partial<HostAppAPI> as HostAppAPI;
    function Child() {
      const host = useHostApi();
      return <div>{host ? 'has-api' : 'missing'}</div>;
    }

    render(
      <HostApiProvider api={api}>
        <Child />
      </HostApiProvider>
    );

    expect(screen.getByText('has-api')).toBeInTheDocument();
  });
});
