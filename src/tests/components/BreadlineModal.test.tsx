// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BreadlineModal } from '../../components/modals/BreadlineModal';
import { useGameStore } from '../../store/gameStore';

describe('BreadlineModal', () => {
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
