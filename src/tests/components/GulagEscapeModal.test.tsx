// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { GulagEscapeModal } from '../../components/modals/GulagEscapeModal';
import { useGameStore } from '../../store/gameStore';

describe('GulagEscapeModal - escape roll in progress', () => {
  let prisonerId = '';

  beforeEach(() => {
    vi.useFakeTimers();
    const store = useGameStore.getState();
    store.resetGame();
    store.initializePlayers([
      { name: 'Ann', piece: 'hammer', isStalin: false },
      { name: 'Ben', piece: 'sickle', isStalin: false },
    ]);
    prisonerId = useGameStore.getState().players[0].id;
    useGameStore.getState().updatePlayer(prisonerId, { inGulag: true, gulagTurns: 1, rubles: 1500 });
    useGameStore.setState({ currentPlayerIndex: 0, turnPhase: 'pre-roll' });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('disables the other escape options until the roll resolves', () => {
    render(<GulagEscapeModal playerId={prisonerId} />);

    fireEvent.click(screen.getByText(/ROLL FOR ESCAPE/));

    expect(screen.getByText(/PAY ₽500/).closest('button')).toBeDisabled();
    expect(screen.getByText(/REQUEST VOUCHER/).closest('button')).toBeDisabled();
    expect(screen.getByText(/INFORM ON ANOTHER/).closest('button')).toBeDisabled();
    expect(screen.getByText(/BRIBE STALIN/).closest('button')).toBeDisabled();
  });

  it("does not resolve the roll into the next player's turn if the modal closes first", () => {
    const { unmount } = render(<GulagEscapeModal playerId={prisonerId} />);
    fireEvent.click(screen.getByText(/ROLL FOR ESCAPE/));

    // The turn moves on to Ben before the roll timer fires
    unmount();
    useGameStore.setState({ currentPlayerIndex: 1, turnPhase: 'pre-roll', isRolling: false });
    act(() => { vi.advanceTimersByTime(5000); });

    expect(useGameStore.getState().turnPhase).toBe('pre-roll');
  });
});
