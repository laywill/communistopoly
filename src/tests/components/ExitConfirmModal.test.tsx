// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ExitConfirmModal from '../../components/modals/ExitConfirmModal';
import GameScreen from '../../components/screens/GameScreen';
import { useGameStore } from '../../store/gameStore';

// Only the menu wiring is under test here: stub the rest of the screen so the
// board, dashboards and Stalin panel are neither rendered nor measured
vi.mock('../../components/board/Board', () => ({ default: () => null }));
vi.mock('../../components/player/PlayerDashboard', () => ({ default: () => null }));
vi.mock('../../components/game/GameLog', () => ({ default: () => null }));
vi.mock('../../components/stalin/StalinPanel', () => ({ default: () => null }));
vi.mock('../../components/modals/RulesModal', () => ({ default: () => null }));
vi.mock('../../components/modals/PendingActionHandler', () => ({ PendingActionHandler: () => null }));

describe('ExitConfirmModal', () => {
  it('renders nothing when closed', () => {
    const { container } = render(<ExitConfirmModal isOpen={false} onClose={vi.fn()} onConfirm={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('only offers END GAME when the caller supports it', () => {
    render(<ExitConfirmModal isOpen onClose={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /end game/i })).not.toBeInTheDocument();
  });

  it('routes each button to its own handler', () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    const onEndGame = vi.fn();
    render(<ExitConfirmModal isOpen onClose={onClose} onConfirm={onConfirm} onEndGame={onEndGame} />);

    fireEvent.click(screen.getByRole('button', { name: 'END GAME & COUNT SCORES' }));
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE PLAYING' }));
    fireEvent.click(screen.getByRole('button', { name: 'ABANDON GAME' }));

    expect(onEndGame).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('GameScreen menu - ending a game', () => {
  beforeEach(() => {
    const store = useGameStore.getState();
    store.resetGame();
    store.initializePlayers([
      { name: 'Stalin', piece: null, isStalin: true },
      { name: 'Ann', piece: 'hammer', isStalin: false },
      { name: 'Ben', piece: 'tank', isStalin: false },
    ]);
    useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 1, turnPhase: 'pre-roll' });
  });

  it('ends the game by agreement from the MENU, so the end screen can show the standings', () => {
    render(<GameScreen />);

    fireEvent.click(screen.getByRole('button', { name: /menu/i }));
    fireEvent.click(screen.getByRole('button', { name: 'END GAME & COUNT SCORES' }));

    const state = useGameStore.getState();
    expect(state.gamePhase).toBe('ended');
    expect(state.gameEndCondition).toBe('unanimous');
    expect(state.winnerId).toBeNull();
  });
});
