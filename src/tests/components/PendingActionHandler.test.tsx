// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { render, act } from '@testing-library/react';
import { PendingActionHandler } from '../../components/modals/PendingActionHandler';
import { useGameStore } from '../../store/gameStore';
import { SOFT_LOCK_GUARD_TAG } from '../../utils/softLockGuard';
import type { PendingActionType } from '../../types/game';

/** A pending action type no modal renders, as a stale save or a future bug could produce. */
function unknownAction(name: string): { type: PendingActionType } {
  const type: string = name;
  return { type: type as PendingActionType };
}

describe('PendingActionHandler - actions with no modal', () => {
  let warn: MockInstance<typeof console.warn>;

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const store = useGameStore.getState();
    store.resetGame();
    store.initializePlayers([
      { name: 'Stalin', piece: null, isStalin: true },
      { name: 'Ann', piece: 'hammer', isStalin: false },
    ]);
    useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 1, turnPhase: 'resolving' });
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('clears an action it cannot render instead of freezing the game, and logs it', () => {
    useGameStore.setState({ pendingAction: unknownAction('mystery-action') });

    render(<PendingActionHandler />);

    expect(useGameStore.getState().pendingAction).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(SOFT_LOCK_GUARD_TAG));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('mystery-action'));
  });

  it('also clears a second unhandled action that replaces the first', () => {
    // Block the first clear so the second action replaces the first while the
    // fallback is still mounted: React then reuses the same component instance
    const realSet = useGameStore.getState().setPendingAction;
    useGameStore.setState({ setPendingAction: vi.fn() });
    useGameStore.setState({ pendingAction: unknownAction('first-mystery') });
    render(<PendingActionHandler />);
    expect(useGameStore.getState().pendingAction?.type).toBe('first-mystery');

    act(() => {
      useGameStore.setState({ setPendingAction: realSet, pendingAction: unknownAction('second-mystery') });
    });

    expect(useGameStore.getState().pendingAction).toBeNull();
  });
});
