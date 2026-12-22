// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import GameEndScreen from '../../components/screens/GameEndScreen';
import { useGameStore } from '../../store/gameStore';

function setupGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
    { name: 'Cat', piece: 'tank', isStalin: false },
  ]);
  const byName = (name: string) => {
    const p = useGameStore.getState().players.find((pl) => pl.name === name);
    if (!p) throw new Error(`missing ${name}`);
    return p;
  };
  return { ann: byName('Ann'), ben: byName('Ben'), cat: byName('Cat') };
}

describe('GameEndScreen', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame();
  });

  it('renders a survivor whose stats entry is missing without throwing (L5)', () => {
    const { ann } = setupGame();
    useGameStore.setState((state) => ({
      gamePhase: 'ended',
      gameEndCondition: 'survivor',
      winnerId: ann.id,
      gameStatistics: { ...state.gameStatistics, playerStats: {} },
    }));

    expect(() => render(<GameEndScreen />)).not.toThrow();
    expect(screen.getByText('COMRADE ANN')).toBeInTheDocument();
    expect(screen.getByText('0 turns')).toBeInTheDocument();
  });

  it('shows final standings for a time-limit ending instead of a blank screen', () => {
    setupGame();
    useGameStore.setState({ gamePhase: 'ended', gameEndCondition: 'timeout', winnerId: null });

    render(<GameEndScreen />);

    expect(screen.getByText('THE PLAN IS EXTENDED')).toBeInTheDocument();
    expect(screen.getByText('Final Standings')).toBeInTheDocument();
  });

  it('ranks an agreed ending by wealth, eliminated players last, with piece icons', () => {
    const { ann, ben, cat } = setupGame();
    const { updatePlayer } = useGameStore.getState();
    updatePlayer(ann.id, { rubles: 200 });
    updatePlayer(ben.id, { rubles: 900 });
    updatePlayer(cat.id, { rubles: 5000, isEliminated: true });
    useGameStore.setState({ gamePhase: 'ended', gameEndCondition: 'unanimous', winnerId: null });

    render(<GameEndScreen />);

    const names = Array.from(document.querySelectorAll('.standing-name')).map((el) => el.textContent);
    expect(names).toEqual(['Ben', 'Ann', 'Cat (eliminated)']);
    expect(screen.getByText('🏆')).toBeInTheDocument();
    expect(screen.getByText('🔨')).toBeInTheDocument();
    expect(screen.queryByText('hammer')).not.toBeInTheDocument();
  });
});
