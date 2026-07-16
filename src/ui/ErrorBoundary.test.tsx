import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ErrorBoundary } from './ErrorBoundary';

function ThrowError(): never {
  throw new Error('Failed to load');
}

describe(ErrorBoundary.name, () => {
  it('renders its fallback when a child throws', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(
      <ErrorBoundary fallback={<p>Feature unavailable</p>}>
        <ThrowError />
      </ErrorBoundary>
    );

    expect(screen.getByText('Feature unavailable')).toBeInTheDocument();
    consoleError.mockRestore();
  });
});
