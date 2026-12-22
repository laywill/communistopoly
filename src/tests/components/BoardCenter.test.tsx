// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import BoardCenter from '../../components/board/BoardCenter';
import { useGameStore } from '../../store/gameStore';
import { STRANDED_TURN_DELAY_MS } from '../../hooks/useStrandedTurn';
import { SOFT_LOCK_GUARD_TAG } from '../../utils/softLockGuard';

/** Ann (index 1) is the current player; Stalin sits at index 0 as in a real game. */
function setUpTurn(state: Partial<ReturnType<typeof useGameStore.getState>> = {}) {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
  ]);
  useGameStore.setState({
    gamePhase: 'playing',
    currentPlayerIndex: 1,
    pendingAction: null,
    isRolling: false,
    ...state,
  });
}

function putAnnInGulag() {
  useGameStore.getState().updatePlayer('player-1', { inGulag: true, gulagTurns: 1 });
}

describe('BoardCenter - turn controls beside the dice', () => {
  let warn: MockInstance<typeof console.warn>;

  beforeEach(() => {
    vi.useFakeTimers();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
    vi.useRealTimers();
  });

  it('offers FINISH MOVING while a free player is moving, and it finishes the move', () => {
    const finishMoving = vi.fn();
    setUpTurn({ turnPhase: 'moving', hasRolled: true, finishMoving });
    render(<BoardCenter />);

    fireEvent.click(screen.getByRole('button', { name: 'FINISH MOVING' }));

    expect(finishMoving).toHaveBeenCalledTimes(1);
  });

  it('hides FINISH MOVING from a Gulag prisoner, whose escape attempt handles movement', () => {
    setUpTurn({ turnPhase: 'moving', hasRolled: true });
    putAnnInGulag();
    render(<BoardCenter />);

    expect(screen.queryByRole('button', { name: 'FINISH MOVING' })).not.toBeInTheDocument();
  });

  it('offers END TURN once the turn is over, and it ends the turn', () => {
    const endTurn = vi.fn();
    setUpTurn({ turnPhase: 'post-turn', hasRolled: true, endTurn });
    render(<BoardCenter />);

    fireEvent.click(screen.getByRole('button', { name: 'END TURN' }));

    expect(endTurn).toHaveBeenCalledTimes(1);
  });

  it('shows no END TURN mid-turn while a modal is still open', () => {
    setUpTurn({ turnPhase: 'resolving', hasRolled: true, pendingAction: { type: 'tax-payment' } });
    render(<BoardCenter />);
    act(() => { vi.advanceTimersByTime(STRANDED_TURN_DELAY_MS * 2); });

    expect(screen.queryByRole('button', { name: 'END TURN' })).not.toBeInTheDocument();
    expect(warn).not.toHaveBeenCalled();
  });

  it('offers END TURN, and logs the soft-lock, when a turn is stranded in resolving', () => {
    setUpTurn({ turnPhase: 'resolving', hasRolled: true });
    render(<BoardCenter />);
    expect(screen.queryByRole('button', { name: 'END TURN' })).not.toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(STRANDED_TURN_DELAY_MS); });

    expect(screen.getByRole('button', { name: 'END TURN' })).toBeInTheDocument();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(SOFT_LOCK_GUARD_TAG));
  });

  it('does not celebrate doubles left over from before this turn', () => {
    setUpTurn({ turnPhase: 'pre-roll', hasRolled: false, dice: [3, 3] });
    render(<BoardCenter />);

    expect(screen.queryByText('DOUBLES!')).not.toBeInTheDocument();
  });

  it("celebrates doubles from this turn's roll", () => {
    setUpTurn({ turnPhase: 'moving', hasRolled: true, dice: [3, 3] });
    render(<BoardCenter />);

    expect(screen.getByText('DOUBLES!')).toBeInTheDocument();
  });
});
