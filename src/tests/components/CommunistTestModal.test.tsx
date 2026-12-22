// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CommunistTestModal } from '../../components/modals/CommunistTestModal';
import { useGameStore } from '../../store/gameStore';
import type { TestQuestion } from '../../data/communistTestQuestions';

const TRICK: TestQuestion = {
  id: 'test-trick',
  difficulty: 'trick',
  question: 'Is the Party ever wrong?',
  answer: 'No',
  reward: 0,
  penalty: 0,
};

const ANN = 'player-1';

describe('CommunistTestModal - trick questions', () => {
  beforeEach(() => {
    const store = useGameStore.getState();
    store.resetGame();
    store.initializePlayers([
      { name: 'Stalin', piece: null, isStalin: true },
      { name: 'Ann', piece: 'hammer', isStalin: false },
    ]);
    useGameStore.setState({
      gamePhase: 'playing',
      currentPlayerIndex: 1,
      turnPhase: 'resolving',
      pendingAction: { type: 'draw-communist-test', data: { playerId: ANN } },
    });
  });

  it.each([
    ['✓ CORRECT'],
    ['✗ INCORRECT'],
  ])('asks Stalin to judge after the reader marks %s', (mark) => {
    render(<CommunistTestModal question={TRICK} testedPlayerId={ANN} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: mark }));

    expect(screen.getByText('TRICK QUESTION')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /PUNISH/ })).toBeInTheDocument();
  });

  it("applies Stalin's judgement and moves the turn on, instead of stranding it in resolving", () => {
    render(<CommunistTestModal question={TRICK} testedPlayerId={ANN} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }));
    fireEvent.click(screen.getByRole('button', { name: /PUNISH/ }));

    const state = useGameStore.getState();
    expect(state.pendingAction).toBeNull();
    expect(state.turnPhase).toBe('post-turn');
    expect(state.players.find((p) => p.id === ANN)?.consecutiveFailedTests).toBe(1);
  });
});
