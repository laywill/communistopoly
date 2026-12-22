// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PropertyPurchaseModal } from '../../components/modals/PropertyPurchaseModal';
import { useGameStore } from '../../store/gameStore';
import { BOARD_SPACES } from '../../data/spaces';

const UTILITY_ID = BOARD_SPACES.find((s) => s.group === 'utility')?.id ?? -1;

function setupProletariatWithRubles(rubles: number): string {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
  ]);
  const ann = useGameStore.getState().players.find((p) => p.name === 'Ann');
  if (!ann) throw new Error('player missing');
  useGameStore.getState().updatePlayer(ann.id, { rubles, rank: 'proletariat' });
  useGameStore.setState({ turnPhase: 'resolving' });
  return ann.id;
}

function decreePrice() {
  fireEvent.click(screen.getByText('DECREE THE PRICE'));
}

describe('PropertyPurchaseModal - utility donation for low ranks', () => {
  beforeEach(() => {
    expect(UTILITY_ID).toBeGreaterThan(-1);
  });

  it('lets a Proletariat who cannot afford the donation decline, so the turn can continue', () => {
    const playerId = setupProletariatWithRubles(-5);
    const onClose = vi.fn();
    render(<PropertyPurchaseModal spaceId={UTILITY_ID} playerId={playerId} onClose={onClose} />);

    decreePrice();
    fireEvent.click(screen.getByText('DECLINE - Leave for the State'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().turnPhase).toBe('post-turn');
    expect(useGameStore.getState().players.find((p) => p.id === playerId)?.rubles).toBe(-5);
  });

  it('explains that the donation is waived when the player cannot afford it', () => {
    const playerId = setupProletariatWithRubles(10);
    render(<PropertyPurchaseModal spaceId={UTILITY_ID} playerId={playerId} onClose={vi.fn()} />);

    decreePrice();

    expect(screen.getByText(/State waives it/)).toBeInTheDocument();
  });

  it('still forces a Proletariat who can afford it to donate, with no decline option', () => {
    const playerId = setupProletariatWithRubles(1500);
    render(<PropertyPurchaseModal spaceId={UTILITY_ID} playerId={playerId} onClose={vi.fn()} />);

    decreePrice();

    expect(screen.queryByText('DECLINE - Leave for the State')).not.toBeInTheDocument();
    expect(screen.getByText('DONATE to State')).toBeEnabled();
  });

  it('does not close when the backdrop is clicked', () => {
    const playerId = setupProletariatWithRubles(1500);
    const onClose = vi.fn();
    const { container } = render(
      <PropertyPurchaseModal spaceId={UTILITY_ID} playerId={playerId} onClose={onClose} />
    );

    fireEvent.click(container.firstChild as HTMLElement);

    expect(onClose).not.toHaveBeenCalled();
  });
});
