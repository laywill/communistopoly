// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TaxModal } from '../../components/modals/TaxModal';
import { useGameStore } from '../../store/gameStore';

const STALIN = 'player-0';
const ANN = 'player-1';
const BEN = 'player-2';

const REVOLUTIONARY_CONTRIBUTION = 4;
const BOURGEOIS_DECADENCE = 38;
const LENINS_MAUSOLEUM = 37; // baseCost 350
const STALINS_OFFICE = 39; // baseCost 400

function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
  ]);
  useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 1, turnPhase: 'resolving' });
}

function player(id: string) {
  const found = useGameStore.getState().players.find((p) => p.id === id);
  if (!found) throw new Error(`player ${id} missing`);
  return found;
}

function lastLogMessage(): string | undefined {
  const log = useGameStore.getState().gameLog;
  return log.length > 0 ? log[log.length - 1].message : undefined;
}

/** Gives a player custody of properties, keeping both sides of the record in step. */
function grantProperties(playerId: string, holdings: { spaceId: number; level: number }[]) {
  const store = useGameStore.getState();
  for (const { spaceId, level } of holdings) {
    store.setPropertyCustodian(spaceId, playerId);
    store.updateCollectivizationLevel(spaceId, level);
  }
  store.updatePlayer(playerId, {
    properties: [...player(playerId).properties, ...holdings.map((h) => String(h.spaceId))],
  });
}

function renderTax(spaceId: number, playerId = ANN) {
  const onClose = vi.fn();
  const utils = render(<TaxModal spaceId={spaceId} playerId={playerId} onClose={onClose} />);
  return { ...utils, onClose };
}

function expectTurnResolved(onClose: ReturnType<typeof vi.fn>) {
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(useGameStore.getState().pendingAction).toBeNull();
  expect(useGameStore.getState().turnPhase).toBe('post-turn');
}

describe('TaxModal - guards', () => {
  beforeEach(setUpGame);

  it('renders nothing for an unknown space', () => {
    const { container } = renderTax(999);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing for an unknown player', () => {
    const { container } = renderTax(REVOLUTIONARY_CONTRIBUTION, 'nobody');
    expect(container).toBeEmptyDOMElement();
  });
});

describe('TaxModal - Revolutionary Contribution', () => {
  beforeEach(setUpGame);

  it('shows the wealth breakdown including property and improvement values', () => {
    useGameStore.getState().updatePlayer(ANN, { rubles: 1000 });
    // 350 + 400 base cost, +200 for level 2, +600 for level 5 (4 x 100 + 200)
    grantProperties(ANN, [
      { spaceId: STALINS_OFFICE, level: 2 },
      { spaceId: LENINS_MAUSOLEUM, level: 5 },
    ]);
    // A stale holding that matches no property is ignored
    useGameStore.getState().updatePlayer(ANN, {
      properties: [...player(ANN).properties, String(REVOLUTIONARY_CONTRIBUTION)],
    });

    renderTax(REVOLUTIONARY_CONTRIBUTION);

    expect(screen.getByRole('heading', { name: 'Revolutionary Contribution' })).toBeInTheDocument();
    expect(screen.getByText('₽1000')).toBeInTheDocument();
    expect(screen.getByText('₽1550')).toBeInTheDocument();
    expect(screen.getByText('₽2550')).toBeInTheDocument();
    // 15% of 2550, rounded down
    expect(screen.getByText('₽382')).toBeInTheDocument();
    expect(screen.getByText('₽200')).toBeInTheDocument();
    expect(screen.queryByText('PAY TAX')).not.toBeInTheDocument();
  });

  it('moves to the audit decision once a method is chosen', () => {
    renderTax(REVOLUTIONARY_CONTRIBUTION);

    fireEvent.click(screen.getByRole('button', { name: /Flat Rate/ }));

    expect(screen.queryByRole('button', { name: /15% of Total Wealth/ })).not.toBeInTheDocument();
    expect(screen.getByText(/STALIN'S AUDIT DECISION/)).toBeInTheDocument();
    expect(screen.getByText('Flat Rate (₽200)')).toBeInTheDocument();
  });

  it('charges 15% of wealth when that is chosen and Stalin waives the audit', () => {
    const treasury = useGameStore.getState().stateTreasury;
    const { onClose } = renderTax(REVOLUTIONARY_CONTRIBUTION);

    fireEvent.click(screen.getByRole('button', { name: /15% of Total Wealth/ }));
    expect(screen.getByText('15% (₽225)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'NO AUDIT - Accept Payment' }));

    expect(player(ANN).rubles).toBe(1500 - 225);
    expect(useGameStore.getState().stateTreasury).toBe(treasury + 225);
    expect(lastLogMessage()).toBe('Ann paid ₽225 Revolutionary Contribution');
    expectTurnResolved(onClose);
  });

  it('charges the flat rate when that is chosen and Stalin waives the audit', () => {
    const { onClose } = renderTax(REVOLUTIONARY_CONTRIBUTION);

    fireEvent.click(screen.getByRole('button', { name: /Flat Rate/ }));
    fireEvent.click(screen.getByRole('button', { name: 'NO AUDIT - Accept Payment' }));

    expect(player(ANN).rubles).toBe(1300);
    expect(lastLogMessage()).toBe('Ann paid ₽200 Revolutionary Contribution');
    expectTurnResolved(onClose);
  });

  it('sends a player who cannot afford their chosen contribution to liquidation', () => {
    useGameStore.getState().updatePlayer(ANN, { rubles: 100 });
    grantProperties(ANN, [{ spaceId: STALINS_OFFICE, level: 0 }]);
    const { onClose } = renderTax(REVOLUTIONARY_CONTRIBUTION);

    fireEvent.click(screen.getByRole('button', { name: /Flat Rate/ }));
    fireEvent.click(screen.getByRole('button', { name: 'NO AUDIT - Accept Payment' }));

    expect(useGameStore.getState().pendingAction).toEqual({
      type: 'liquidation-required',
      data: { playerId: ANN, amountOwed: 200, creditorId: 'state', reason: 'Revolutionary Contribution' },
    });
    expect(player(ANN).rubles).toBe(100);
    expect(onClose).not.toHaveBeenCalled();
    expect(useGameStore.getState().turnPhase).toBe('resolving');
  });
});

describe('TaxModal - Bourgeois Decadence Tax', () => {
  beforeEach(setUpGame);

  it('charges ₽100 with no demotion when someone else is wealthier', () => {
    // Ben: 1000 + 350 base + 600 for a People's Palace = 1950, more than Ann's 1500
    useGameStore.getState().updatePlayer(BEN, { rubles: 1000 });
    grantProperties(BEN, [{ spaceId: LENINS_MAUSOLEUM, level: 5 }]);
    useGameStore.getState().updatePlayer(ANN, { rank: 'partyMember' });
    const treasury = useGameStore.getState().stateTreasury;
    const { onClose } = renderTax(BOURGEOIS_DECADENCE);

    expect(screen.queryByText(/YOU ARE THE WEALTHIEST COMRADE/)).not.toBeInTheDocument();
    expect(screen.getByText('₽100')).toBeInTheDocument();
    expect(screen.getByText('₽1500')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'PAY TAX' }));

    expect(player(ANN).rubles).toBe(1400);
    expect(player(ANN).rank).toBe('partyMember');
    expect(useGameStore.getState().stateTreasury).toBe(treasury + 100);
    expect(lastLogMessage()).toBe('Ann paid ₽100 Bourgeois Decadence Tax');
    expectTurnResolved(onClose);
  });

  it('charges the wealthiest comrade ₽200 and demotes them, ignoring Stalin and counting ties', () => {
    // Ben: 1000 + 400 base + 100 for level 1 = 1500, a tie with Ann
    useGameStore.getState().updatePlayer(BEN, { rubles: 1000 });
    grantProperties(BEN, [{ spaceId: STALINS_OFFICE, level: 1 }]);
    useGameStore.getState().updatePlayer(BEN, {
      properties: [...player(BEN).properties, String(REVOLUTIONARY_CONTRIBUTION)],
    });
    useGameStore.getState().updatePlayer(STALIN, { rubles: 99999 });
    useGameStore.getState().updatePlayer(ANN, { rank: 'partyMember' });
    const treasury = useGameStore.getState().stateTreasury;
    const { onClose } = renderTax(BOURGEOIS_DECADENCE);

    expect(screen.getByText(/YOU ARE THE WEALTHIEST COMRADE/)).toBeInTheDocument();
    expect(screen.getByText('₽200')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'PAY TAX & ACCEPT DEMOTION' }));

    expect(player(ANN).rubles).toBe(1300);
    expect(player(ANN).rank).toBe('proletariat');
    expect(useGameStore.getState().stateTreasury).toBe(treasury + 200);
    expect(lastLogMessage()).toBe(
      'Ann paid ₽200 Bourgeois Decadence Tax as the wealthiest comrade - demoted for capitalist tendencies!'
    );
    expectTurnResolved(onClose);
  });

  it('sends a player who cannot afford the tax to liquidation', () => {
    useGameStore.getState().updatePlayer(ANN, { rubles: 50 });
    const { onClose } = renderTax(BOURGEOIS_DECADENCE);

    fireEvent.click(screen.getByRole('button', { name: 'PAY TAX' }));

    expect(useGameStore.getState().pendingAction).toEqual({
      type: 'liquidation-required',
      data: { playerId: ANN, amountOwed: 100, creditorId: 'state', reason: 'Bourgeois Decadence Tax' },
    });
    expect(player(ANN).rubles).toBe(50);
    expect(onClose).not.toHaveBeenCalled();
  });
});
