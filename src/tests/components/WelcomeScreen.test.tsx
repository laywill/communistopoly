// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import WelcomeScreen from '../../components/screens/WelcomeScreen';
import { useGameStore } from '../../store/gameStore';

function startGameInProgress() {
  const store = useGameStore.getState();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
  ]);
}

describe('WelcomeScreen', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('offers a new game and the rules, but nothing to continue on a fresh start', () => {
    render(<WelcomeScreen onShowRules={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'NEW GAME' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'HOW TO PLAY' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'CONTINUE GAME' })).toBeDisabled();
  });

  it('starts a new game without asking when there is no saved game', () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    render(<WelcomeScreen onShowRules={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'NEW GAME' }));

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(useGameStore.getState().gamePhase).toBe('setup');
  });

  it('moves to player setup with a clean slate once discarding the saved game is confirmed', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    startGameInProgress();
    render(<WelcomeScreen onShowRules={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'NEW GAME' }));

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    const state = useGameStore.getState();
    expect(state.gamePhase).toBe('setup');
    expect(state.players).toEqual([]);
  });

  it('keeps the saved game when discarding it is cancelled', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    startGameInProgress();
    render(<WelcomeScreen onShowRules={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'NEW GAME' }));

    const state = useGameStore.getState();
    expect(state.gamePhase).toBe('welcome');
    expect(state.players).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'CONTINUE GAME' })).toBeEnabled();
  });

  it('shows the rules when HOW TO PLAY is pressed', () => {
    const onShowRules = vi.fn();
    render(<WelcomeScreen onShowRules={onShowRules} />);

    fireEvent.click(screen.getByRole('button', { name: 'HOW TO PLAY' }));

    expect(onShowRules).toHaveBeenCalledTimes(1);
  });

  it('lets a saved game in progress be continued (#324)', () => {
    startGameInProgress();
    render(<WelcomeScreen onShowRules={vi.fn()} />);

    const continueButton = screen.getByRole('button', { name: 'CONTINUE GAME' });
    expect(continueButton).toBeEnabled();

    fireEvent.click(continueButton);

    const state = useGameStore.getState();
    expect(state.gamePhase).toBe('playing');
    expect(state.players).toHaveLength(3);
  });

  it('has nothing to continue once the saved game has finished', () => {
    startGameInProgress();
    useGameStore.getState().endGame('unanimous', null);
    useGameStore.setState({ gamePhase: 'welcome' });
    render(<WelcomeScreen onShowRules={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'CONTINUE GAME' })).toBeDisabled();
  });
});
