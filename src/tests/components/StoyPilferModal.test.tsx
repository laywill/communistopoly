// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import StoyPilferModal from '../../components/modals/StoyPilferModal';
import { useGameStore } from '../../store/gameStore';

const ANN = 'player-1';

function setUpGame() {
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
    turnPhase: 'resolving',
    pendingAction: { type: 'stoy-pilfer' },
  });
}

function ann() {
  const found = useGameStore.getState().players.find((p) => p.id === ANN);
  if (!found) throw new Error('Ann missing');
  return found;
}

/** Makes every die roll land on `face` (1-6). */
function fixDie(face: number) {
  vi.spyOn(Math, 'random').mockReturnValue((face - 1) / 6);
}

describe('StoyPilferModal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setUpGame();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('greets the player and offers the pilfering attempt', () => {
    render(<StoyPilferModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText('STOY CHECKPOINT')).toBeInTheDocument();
    expect(screen.getByText(/Comrade Ann, you have landed exactly on the STOY checkpoint!/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ATTEMPT PILFERING' })).toBeInTheDocument();
  });

  it('animates the die, then steals ₽100 from the Treasury on a roll of 4 or more', () => {
    fixDie(4);
    const treasury = useGameStore.getState().stateTreasury;
    const onClose = vi.fn();
    render(<StoyPilferModal playerId={ANN} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'ATTEMPT PILFERING' }));

    // Rolling: the button is gone and no outcome is shown yet
    expect(screen.queryByRole('button', { name: 'ATTEMPT PILFERING' })).not.toBeInTheDocument();
    expect(screen.queryByText('⚃')).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(100); });
    expect(screen.getByText('⚃')).toBeInTheDocument();
    expect(screen.queryByText(/Success!/)).not.toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(900); });
    expect(screen.getByText('Success! You pilfered ₽100!')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(ann().rubles).toBe(1500);

    act(() => { vi.advanceTimersByTime(2000); });
    expect(ann().rubles).toBe(1600);
    expect(useGameStore.getState().stateTreasury).toBe(treasury - 100);
    expect(useGameStore.getState().pendingAction).toBeNull();
    expect(useGameStore.getState().turnPhase).toBe('post-turn');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('sends the player to the Gulag when caught on a roll of 3 or less', () => {
    fixDie(3);
    const onClose = vi.fn();
    render(<StoyPilferModal playerId={ANN} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'ATTEMPT PILFERING' }));
    act(() => { vi.advanceTimersByTime(1000); });

    expect(screen.getByText('⚂')).toBeInTheDocument();
    expect(screen.getByText('Caught! Off to the Gulag!')).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(2000); });
    expect(ann().inGulag).toBe(true);
    expect(ann().rubles).toBe(1500);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
