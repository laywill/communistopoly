// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary } from '../../components/ErrorBoundary';

function Bomb({ error }: { error: unknown }): never {
  throw error;
}

describe('ErrorBoundary', () => {
  let consoleError: MockInstance<typeof console.error>;

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleError.mockRestore();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('renders its children when nothing goes wrong', () => {
    render(
      <ErrorBoundary>
        <p>All is well, comrade</p>
      </ErrorBoundary>
    );

    expect(screen.getByText('All is well, comrade')).toBeInTheDocument();
    expect(screen.queryByText(/COUNTER-REVOLUTIONARY ERROR/)).not.toBeInTheDocument();
  });

  it('replaces a crashed tree with the error screen, the message and (in development) the stack', () => {
    const error = new Error('Tractor quota exceeded');
    error.stack = 'Error: Tractor quota exceeded\n    at Factory';
    render(
      <ErrorBoundary>
        <Bomb error={error} />
      </ErrorBoundary>
    );

    expect(screen.getByRole('heading', { name: 'A COUNTER-REVOLUTIONARY ERROR HAS OCCURRED' })).toBeInTheDocument();
    expect(screen.getByText('Tractor quota exceeded')).toBeInTheDocument();
    expect(screen.getByText(/at Factory/)).toBeInTheDocument();
    expect(consoleError).toHaveBeenCalledWith('ErrorBoundary caught an error:', error, expect.anything());
  });

  it('hides the stack trace outside development', () => {
    vi.stubEnv('DEV', false);
    const error = new Error('Secret plans');
    error.stack = 'Error: Secret plans\n    at Kremlin';
    const { container } = render(
      <ErrorBoundary>
        <Bomb error={error} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Secret plans')).toBeInTheDocument();
    expect(container.querySelector('.error-stack')).toBeNull();
  });

  it('falls back to a generic message when the thrown value has no message', () => {
    render(
      <ErrorBoundary>
        <Bomb error={null} />
      </ErrorBoundary>
    );

    expect(screen.getByText('An unknown error occurred')).toBeInTheDocument();
  });

  it('reloads the page from the restart button', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    render(
      <ErrorBoundary>
        <Bomb error={new Error('Boom')} />
      </ErrorBoundary>
    );

    fireEvent.click(screen.getByRole('button', { name: /RESTART THE REVOLUTION/ }));

    expect(reload).toHaveBeenCalledTimes(1);
  });
});
