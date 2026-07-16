import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ErrorState } from './ErrorState';

describe(ErrorState.name, () => {
  it('renders string error messages', () => {
    render(<ErrorState error="Failed to load assets" />);

    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load assets');
  });

  it('renders Error instances', () => {
    render(<ErrorState error={new Error('Request failed')} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Request failed');
  });

  it('falls back for unknown values', () => {
    render(<ErrorState error={{ code: 500 }} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
  });

  it('renders a retry action when onRetry is provided', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(<ErrorState error="Failed to load assets" onRetry={onRetry} />);

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('renders compact errors for inline surfaces', () => {
    render(<ErrorState error="Search failed" compact />);

    expect(screen.getByRole('alert')).toHaveTextContent('Search failed');
  });
});
