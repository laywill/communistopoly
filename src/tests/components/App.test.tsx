// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import App from '../../App';
import { useGameStore } from '../../store/gameStore';

describe('App - screen flow', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame();
  });

  it('opens on the welcome screen', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: 'NEW GAME' })).toBeInTheDocument();
    expect(screen.queryByText('REGISTER THE PROLETARIAT')).not.toBeInTheDocument();
    expect(screen.queryByText(/PEOPLE'S TRIBUNAL/)).not.toBeInTheDocument();
  });

  it('shows and hides the rules from the welcome screen', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'HOW TO PLAY' }));
    expect(screen.getByRole('heading', { name: /HOW TO PLAY COMMUNISTOPOLY/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'CLOSE' }));
    expect(screen.queryByRole('heading', { name: /HOW TO PLAY COMMUNISTOPOLY/ })).not.toBeInTheDocument();
  });

  it('walks from welcome, through setup, into the game and on to the final standings', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'NEW GAME' }));
    expect(screen.getByText('REGISTER THE PROLETARIAT')).toBeInTheDocument();

    const names = screen.getAllByPlaceholderText('Enter name...');
    fireEvent.change(names[0], { target: { value: 'Joseph' } });
    fireEvent.change(names[1], { target: { value: 'Ann' } });
    fireEvent.change(names[2], { target: { value: 'Ben' } });
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'hammer' } });
    fireEvent.change(selects[1], { target: { value: 'tank' } });
    fireEvent.click(screen.getByRole('button', { name: 'BEGIN THE REVOLUTION' }));

    expect(screen.queryByText('REGISTER THE PROLETARIAT')).not.toBeInTheDocument();
    expect(screen.getByText('SOVIET CENTER')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /MENU/ }));
    fireEvent.click(screen.getByRole('button', { name: 'END GAME & COUNT SCORES' }));

    expect(screen.queryByText('SOVIET CENTER')).not.toBeInTheDocument();
    expect(screen.getByText('THE FIVE-YEAR PLAN IS COMPLETE')).toBeInTheDocument();
  });

  it('shows the tribunal over the game whenever one is in session', () => {
    const store = useGameStore.getState();
    store.initializePlayers([
      { name: 'Stalin', piece: null, isStalin: true },
      { name: 'Ann', piece: 'hammer', isStalin: false },
      { name: 'Ben', piece: 'tank', isStalin: false },
    ]);
    useGameStore.setState({ gamePhase: 'playing', pendingAction: null });
    render(<App />);
    expect(screen.queryByText(/PEOPLE'S TRIBUNAL/)).not.toBeInTheDocument();

    act(() => {
      useGameStore.getState().initiateDenouncement('player-1', 'player-2', 'Hoarding grain');
    });

    expect(screen.getByText(/PEOPLE'S TRIBUNAL/)).toBeInTheDocument();
    expect(screen.getByText('SOVIET CENTER')).toBeInTheDocument();
  });

  it('reopens a saved game on the welcome screen and resumes it with CONTINUE GAME (#324)', async () => {
    const store = useGameStore.getState();
    store.initializePlayers([
      { name: 'Stalin', piece: null, isStalin: true },
      { name: 'Ann', piece: 'hammer', isStalin: false },
      { name: 'Ben', piece: 'tank', isStalin: false },
    ]);
    useGameStore.setState({ gamePhase: 'playing', pendingAction: null });
    useGameStore.getState().initiateDenouncement('player-1', 'player-2', 'Hoarding grain');

    // Reload the page: the save is rehydrated from localStorage
    await act(async () => {
      await useGameStore.persist.rehydrate();
    });
    render(<App />);

    // The tribunal waits for the game to resume rather than covering the menu
    expect(screen.queryByText(/PEOPLE'S TRIBUNAL/)).not.toBeInTheDocument();
    expect(screen.queryByText('SOVIET CENTER')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE GAME' }));

    expect(screen.getByText('SOVIET CENTER')).toBeInTheDocument();
    expect(screen.getByText(/PEOPLE'S TRIBUNAL/)).toBeInTheDocument();
  });
});
