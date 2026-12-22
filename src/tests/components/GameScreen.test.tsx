// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import GameScreen from '../../components/screens/GameScreen';
import App from '../../App';
import { useGameStore } from '../../store/gameStore';

function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
  ]);
  useGameStore.setState({ gamePhase: 'playing', turnPhase: 'pre-roll', pendingAction: null });
}

function quickReset(init: KeyboardEventInit = { ctrlKey: true, shiftKey: true, key: 'R' }) {
  fireEvent.keyDown(window, init);
}

describe('GameScreen', () => {
  beforeEach(setUpGame);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lays out the board, the Party record and the header controls', () => {
    render(<GameScreen />);

    expect(screen.getByRole('heading', { name: 'COMMUNISTOPOLY' })).toBeInTheDocument();
    expect(screen.getByText('SOVIET CENTER')).toBeInTheDocument();
    expect(screen.getByText('OFFICIAL PARTY RECORD')).toBeInTheDocument();
    expect(screen.queryByText('THE PARTY CONGRESS')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /HOW TO PLAY/ })).not.toBeInTheDocument();
  });

  it('opens and closes the rules', () => {
    render(<GameScreen />);

    fireEvent.click(screen.getByRole('button', { name: /RULES/ }));
    expect(screen.getByRole('heading', { name: /HOW TO PLAY/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'CLOSE' }));
    expect(screen.queryByRole('heading', { name: /HOW TO PLAY/ })).not.toBeInTheDocument();
  });

  it('opens the menu and lets the table carry on playing', () => {
    render(<GameScreen />);

    fireEvent.click(screen.getByRole('button', { name: /MENU/ }));
    expect(screen.getByText('THE PARTY CONGRESS')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE PLAYING' }));
    expect(screen.queryByText('THE PARTY CONGRESS')).not.toBeInTheDocument();
    expect(useGameStore.getState().gamePhase).toBe('playing');
  });

  // Resetting empties the player list, so (as in production) the game screen
  // is rendered inside App, which swaps it for the welcome screen.
  it('abandons the game back to the welcome screen from the menu', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /MENU/ }));
    fireEvent.click(screen.getByRole('button', { name: 'ABANDON GAME' }));

    const state = useGameStore.getState();
    expect(state.gamePhase).toBe('welcome');
    expect(state.players).toEqual([]);
    expect(screen.queryByText('THE PARTY CONGRESS')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'NEW GAME' })).toBeInTheDocument();
  });

  it('ends the game by agreement and counts the scores from the menu', () => {
    render(<GameScreen />);

    fireEvent.click(screen.getByRole('button', { name: /MENU/ }));
    fireEvent.click(screen.getByRole('button', { name: 'END GAME & COUNT SCORES' }));

    const state = useGameStore.getState();
    expect(state.gamePhase).toBe('ended');
    expect(state.gameEndCondition).toBe('unanimous');
    expect(state.winnerId).toBeNull();
    expect(screen.queryByText('THE PARTY CONGRESS')).not.toBeInTheDocument();
  });

  it('quick-resets with Ctrl+Shift+R once the player confirms', () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    render(<App />);

    quickReset();

    expect(confirm).toHaveBeenCalledWith('Quick reset game? All progress will be lost.');
    expect(useGameStore.getState().gamePhase).toBe('welcome');
    expect(screen.getByRole('button', { name: 'NEW GAME' })).toBeInTheDocument();
  });

  it('keeps the game when the quick reset is declined', () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    render(<GameScreen />);

    quickReset();

    expect(useGameStore.getState().gamePhase).toBe('playing');
  });

  it.each<[string, KeyboardEventInit]>([
    ['R without modifiers', { key: 'R' }],
    ['Ctrl+R (browser refresh)', { ctrlKey: true, key: 'R' }],
    ['Ctrl+Shift+T', { ctrlKey: true, shiftKey: true, key: 'T' }],
  ])('ignores %s', (_label, init) => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    render(<GameScreen />);

    quickReset(init);

    expect(confirm).not.toHaveBeenCalled();
    expect(useGameStore.getState().gamePhase).toBe('playing');
  });

  it('stops listening for the shortcut once unmounted', () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    const { unmount } = render(<GameScreen />);

    unmount();
    quickReset();

    expect(confirm).not.toHaveBeenCalled();
  });
});
