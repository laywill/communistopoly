// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ConfessionModal from '../../components/modals/ConfessionModal';
import { useGameStore } from '../../store/gameStore';

const ANN = 'player-1';

function setUpPrisoner() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'sickle', isStalin: false },
  ]);
  useGameStore.setState({ gamePhase: 'playing' });
  useGameStore.getState().updatePlayer(ANN, { inGulag: true, gulagTurns: 3 });
}

function textarea() {
  return screen.getByLabelText('Your Confession:');
}

function submitButton() {
  return screen.getByRole('button', { name: 'SUBMIT CONFESSION' });
}

describe('ConfessionModal', () => {
  beforeEach(setUpPrisoner);

  it('renders nothing for a prisoner who is not in the game', () => {
    const { container } = render(<ConfessionModal prisonerId="ghost" onClose={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('identifies the prisoner, their piece and their Gulag turn', () => {
    render(<ConfessionModal prisonerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText('Comrade Ann')).toBeInTheDocument();
    expect(screen.getByText('sickle')).toBeInTheDocument();
    expect(screen.getByText('Gulag Turn 3/10')).toBeInTheDocument();
  });

  it('counts characters and keeps submission disabled until at least 10 meaningful characters', () => {
    render(<ConfessionModal prisonerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText('0/500 characters')).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();

    fireEvent.change(textarea(), { target: { value: '   I lied   ' } });
    expect(screen.getByText('12/500 characters')).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();

    fireEvent.change(textarea(), { target: { value: 'I hoarded bread' } });
    expect(submitButton()).toBeEnabled();
  });

  it('submits the trimmed confession for Stalin to review and closes', () => {
    const onClose = vi.fn();
    render(<ConfessionModal prisonerId={ANN} onClose={onClose} />);

    fireEvent.change(textarea(), { target: { value: '  I confess to hoarding bread  ' } });
    fireEvent.click(submitButton());

    const { confessions, pendingAction } = useGameStore.getState();
    expect(confessions).toHaveLength(1);
    expect(confessions[0].prisonerId).toBe(ANN);
    expect(confessions[0].confession).toBe('I confess to hoarding bread');
    expect(pendingAction).toEqual({ type: 'review-confession', data: { confessionId: confessions[0].id } });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('cancels without submitting anything', () => {
    const onClose = vi.fn();
    render(<ConfessionModal prisonerId={ANN} onClose={onClose} />);

    fireEvent.change(textarea(), { target: { value: 'I confess to hoarding bread' } });
    fireEvent.click(screen.getByRole('button', { name: 'CANCEL' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().confessions).toHaveLength(0);
  });
});
