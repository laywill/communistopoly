// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BreadlineModal } from '../../components/modals/BreadlineModal';
import { useGameStore } from '../../store/gameStore';

function setupFourPlayers() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
    { name: 'Cat', piece: 'tank', isStalin: false },
  ]);
  const get = (name: string) => {
    const p = useGameStore.getState().players.find((pl) => pl.name === name);
    if (!p) throw new Error(`missing ${name}`);
    return p;
  };
  useGameStore.setState({ turnPhase: 'resolving' });
  return { ann: get('Ann'), ben: get('Ben'), cat: get('Cat') };
}

describe('BreadlineModal', () => {
  it('collects a contribution from each other comrade in turn, then shows the results', () => {
    const { ann, ben, cat } = setupFourPlayers();
    render(<BreadlineModal landingPlayerId={ann.id} onClose={vi.fn()} />);

    // Ben gives ₽50, Cat owes a favour
    fireEvent.click(screen.getByText('💰 Give ₽50'));
    fireEvent.click(screen.getByText('🤝 Owe a Favour'));

    const players = useGameStore.getState().players;
    expect(players.find((p) => p.id === ann.id)?.rubles).toBe(ann.rubles + 50);
    expect(players.find((p) => p.id === ben.id)?.rubles).toBe(ben.rubles - 50);
    expect(players.find((p) => p.id === cat.id)?.owesFavourTo).toContain(ann.id);
    expect(screen.getByText('Breadline Results')).toBeInTheDocument();
    expect(screen.getByText('₽50 in Rubles')).toBeInTheDocument();
    expect(screen.getByText('1 Favour owed')).toBeInTheDocument();
  });

  it('records a refusal as open to denouncement', () => {
    const { ann, cat } = setupFourPlayers();
    useGameStore.getState().updatePlayer(cat.id, { inGulag: true });
    render(<BreadlineModal landingPlayerId={ann.id} onClose={vi.fn()} />);

    fireEvent.click(screen.getByText('❌ REFUSE'));

    expect(screen.getByText('1 player refused to contribute!')).toBeInTheDocument();
    expect(screen.getByText(/Ben can now be denounced/)).toBeInTheDocument();
  });

  it('disables giving rubles when the contributor has under ₽50', () => {
    const { ann, ben, cat } = setupFourPlayers();
    useGameStore.getState().updatePlayer(ben.id, { rubles: 20 });
    useGameStore.getState().updatePlayer(cat.id, { inGulag: true });
    render(<BreadlineModal landingPlayerId={ann.id} onClose={vi.fn()} />);

    expect(screen.getByText('Insufficient funds')).toBeInTheDocument();
    expect(screen.getByText('💰 Give ₽50').closest('button')).toBeDisabled();
  });

  it('does not crash when every other player is in the Gulag, and lets the turn continue', () => {
    const store = useGameStore.getState();
    store.resetGame();
    store.initializePlayers([
      { name: 'Stalin', piece: null, isStalin: true },
      { name: 'Ann', piece: 'hammer', isStalin: false },
      { name: 'Ben', piece: 'sickle', isStalin: false },
      { name: 'Cat', piece: 'tank', isStalin: false },
    ]);
    const players = useGameStore.getState().players;
    const ann = players.find((p) => p.name === 'Ann');
    if (!ann) throw new Error('missing Ann');
    for (const p of players) {
      if (!p.isStalin && p.id !== ann.id) useGameStore.getState().updatePlayer(p.id, { inGulag: true });
    }
    useGameStore.setState({ turnPhase: 'resolving' });
    const onClose = vi.fn();

    expect(() => render(<BreadlineModal landingPlayerId={ann.id} onClose={onClose} />)).not.toThrow();
    expect(screen.getByText('Breadline Results')).toBeInTheDocument();

    fireEvent.click(screen.getByText('CONTINUE'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().turnPhase).toBe('post-turn');
  });
});
