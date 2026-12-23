// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LiquidationModal } from '../../components/modals/LiquidationModal';
import { useGameStore } from '../../store/gameStore';
import type { Player, Property } from '../../types/game';

// Board spaces used below: 1 Camp Vorkuta (₽60), 3 Camp Kolyma (₽60),
// 6 Kolkhoz Sunrise (₽100), 8 Kolkhoz Progress (₽100)
const VORKUTA = 1;
const KOLYMA = 3;
const SUNRISE = 6;
const PROGRESS = 8;

let debtorId = '';
let creditorId = '';

function playerById(id: string): Player {
  const player = useGameStore.getState().players.find((p) => p.id === id);
  if (!player) throw new Error(`player ${id} missing`);
  return player;
}

function propertyAt(spaceId: number): Property {
  const property = useGameStore.getState().properties.find((p) => p.spaceId === spaceId);
  if (!property) throw new Error(`property ${String(spaceId)} missing`);
  return property;
}

function logged(fragment: string): boolean {
  return useGameStore.getState().gameLog.some((e) => e.message.includes(fragment));
}

function timesLogged(fragment: string): number {
  return useGameStore.getState().gameLog.filter((e) => e.message.includes(fragment)).length;
}

function debtEntries(): number {
  return useGameStore.getState().gameLog.filter((e) => e.type === 'payment' && /debt|owes/i.test(e.message)).length;
}

function give(spaceId: number, options: { level?: number; mortgaged?: boolean } = {}) {
  const store = useGameStore.getState();
  store.setPropertyCustodian(spaceId, debtorId);
  store.updateCollectivizationLevel(spaceId, options.level ?? 0);
  if (options.mortgaged === true) {
    useGameStore.setState({
      properties: useGameStore.getState().properties.map((p) =>
        p.spaceId === spaceId ? { ...p, mortgaged: true } : p
      ),
    });
  }
}

function renderModal(amountOwed: number, creditor: string = creditorId) {
  return render(
    <LiquidationModal playerId={debtorId} amountOwed={amountOwed} creditorId={creditor} reason="Rent on Camp Vorkuta" />
  );
}

beforeEach(() => {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
  ]);
  store.initializeProperties();
  const players = useGameStore.getState().players;
  debtorId = players.find((p) => p.name === 'Ann')?.id ?? '';
  creditorId = players.find((p) => p.name === 'Ben')?.id ?? '';
  store.updatePlayer(debtorId, { rubles: 10 });
  store.updatePlayer(creditorId, { rubles: 200 });
  useGameStore.setState({
    turnPhase: 'resolving',
    pendingAction: { type: 'liquidation-required' },
  });
});

describe('LiquidationModal', () => {
  it('renders nothing when the debtor does not exist', () => {
    const { container } = render(
      <LiquidationModal playerId="nobody" amountOwed={50} creditorId="state" reason="Tax" />
    );
    expect(container).toBeEmptyDOMElement();
  });

  describe('when the debtor already has enough rubles', () => {
    beforeEach(() => {
      useGameStore.getState().updatePlayer(debtorId, { rubles: 300 });
    });

    it('summarises the debt and offers to pay it outright', () => {
      renderModal(120);

      expect(screen.getByText('Amount Owed to Ben:')).toBeInTheDocument();
      expect(screen.getByText('Reason: Rent on Camp Vorkuta')).toBeInTheDocument();
      expect(screen.getByText('You have sufficient rubles to pay this debt!')).toBeInTheDocument();
      expect(screen.queryByText('Cannot Pay - Create Debt')).not.toBeInTheDocument();
    });

    it('pays a player creditor and moves the turn on', () => {
      renderModal(120);

      fireEvent.click(screen.getByRole('button', { name: 'Pay ₽120' }));

      const debtor = playerById(debtorId);
      expect(debtor.rubles).toBe(180);
      expect(debtor.debt).toBeNull();
      expect(debtor.debtCreatedAtRound).toBeNull();
      expect(playerById(creditorId).rubles).toBe(320);
      expect(logged('Ann paid ₽120 to Ben by liquidating assets')).toBe(true);
      expect(useGameStore.getState().pendingAction).toBeNull();
      expect(useGameStore.getState().turnPhase).toBe('post-turn');
    });

    it('pays the State treasury when the State is the creditor', () => {
      const treasuryBefore = useGameStore.getState().stateTreasury;
      renderModal(120, 'state');

      expect(screen.getByText('Amount Owed to the State:')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Pay ₽120' }));

      expect(playerById(debtorId).rubles).toBe(180);
      expect(useGameStore.getState().stateTreasury).toBe(treasuryBefore + 120);
      expect(logged('Ann paid ₽120 to the State by liquidating assets')).toBe(true);
    });

    it('still settles the debt when the creditor has left the game', () => {
      renderModal(120, 'ghost');

      fireEvent.click(screen.getByRole('button', { name: 'Pay ₽120' }));

      expect(playerById(debtorId).rubles).toBe(180);
      expect(playerById(creditorId).rubles).toBe(200);
      expect(logged('Ann paid ₽120 to unknown by liquidating assets')).toBe(true);
      expect(useGameStore.getState().turnPhase).toBe('post-turn');
    });
  });

  describe('when the debtor must liquidate', () => {
    it('warns that nothing can be liquidated without properties and records a debt', () => {
      renderModal(100);

      expect(screen.getByText(/Insufficient Rubles - Liquidate Assets/)).toBeInTheDocument();
      expect(screen.getByText('You have no properties to liquidate.')).toBeInTheDocument();
      expect(screen.getByText(/Even liquidating all assets won't cover this debt/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Pay/ })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Cannot Pay - Create Debt' }));

      const debt = playerById(debtorId).debt;
      expect(debt?.amount).toBe(100);
      expect(debt?.creditorId).toBe(creditorId);
      expect(debt?.reason).toBe('Rent on Camp Vorkuta');
      // createDebt writes the only log entry for the new debt
      expect(timesLogged('Ann owes ₽100 to Ben - Rent on Camp Vorkuta')).toBe(1);
      expect(debtEntries()).toBe(1);
      expect(useGameStore.getState().pendingAction).toBeNull();
      expect(useGameStore.getState().turnPhase).toBe('post-turn');
    });

    it('lists each property with the liquidation options it allows', () => {
      give(VORKUTA);
      give(KOLYMA, { level: 2 });
      give(SUNRISE, { level: 5 });
      give(PROGRESS, { mortgaged: true });
      renderModal(1000);

      // ₽10 cash + ₽30 Vorkuta mortgage + (₽100 + ₽30) Kolyma + (₽300 + ₽50) Sunrise
      expect(screen.getByText('₽520')).toBeInTheDocument();
      expect(screen.getByText('Camp Vorkuta')).toBeInTheDocument();
      expect(screen.getByText(/Collectivization: Party Oversight/)).toBeInTheDocument();
      expect(screen.getByText(/Collectivization: People's Palace/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Mortgage (₽30)' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sell 1 Level (₽50)' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sell 1 Level (₽100)' })).toBeInTheDocument();
      expect(screen.getByText('MORTGAGED')).toBeInTheDocument();
      expect(screen.getByText('Already Mortgaged')).toBeInTheDocument();
      // Only Vorkuta can be mortgaged: improved and mortgaged properties cannot
      expect(screen.getAllByRole('button', { name: /^Mortgage/ })).toHaveLength(1);
    });

    it('skips properties whose board space cannot be found', () => {
      useGameStore.setState({
        properties: [
          ...useGameStore.getState().properties,
          { spaceId: 999, custodianId: debtorId, collectivizationLevel: 0, mortgaged: false },
        ],
      });
      renderModal(100);

      expect(screen.queryByText('You have no properties to liquidate.')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Mortgage/ })).not.toBeInTheDocument();
      // A missing space is worth nothing, so the total is just the cash
      expect(screen.getAllByText('₽10')).toHaveLength(2);
    });

    it('records a debt without the Gulag warning when assets could cover it', () => {
      give(SUNRISE, { level: 5 });
      renderModal(100, 'state');

      expect(screen.queryByText(/Even liquidating all assets/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Cannot Pay - Create Debt' }));

      expect(playerById(debtorId).debt?.creditorId).toBe('state');
      expect(timesLogged('Ann owes ₽100 to the State - Rent on Camp Vorkuta')).toBe(1);
      expect(debtEntries()).toBe(1);
      expect(useGameStore.getState().turnPhase).toBe('post-turn');
    });

    it('sells one improvement level and keeps the modal open while still short', () => {
      give(KOLYMA, { level: 2 });
      renderModal(200);

      fireEvent.click(screen.getByRole('button', { name: 'Sell 1 Level (₽50)' }));

      expect(propertyAt(KOLYMA).collectivizationLevel).toBe(1);
      expect(playerById(debtorId).rubles).toBe(60);
      expect(logged('Ann sold improvements on Camp Kolyma for ₽50')).toBe(true);
      expect(useGameStore.getState().turnPhase).toBe('resolving');
      expect(playerById(debtorId).debt).toBeNull();
    });

    it('pays for a sold improvement out of the State treasury (#335)', () => {
      useGameStore.setState({ stateTreasury: 500 });
      give(KOLYMA, { level: 2 });
      renderModal(200);

      fireEvent.click(screen.getByRole('button', { name: 'Sell 1 Level (₽50)' }));

      expect(playerById(debtorId).rubles).toBe(60);
      expect(useGameStore.getState().stateTreasury).toBe(450);
    });

    it('judges the debt from the capped balance when a Bread Loaf sells near its wealth cap', () => {
      // ₽990 + ₽50 sale = ₽1040, but the Bread Loaf cap keeps ₽1000 and donates ₽40
      useGameStore.getState().updatePlayer(debtorId, { piece: 'breadLoaf', rubles: 990 });
      give(KOLYMA, { level: 1 });
      renderModal(1020);

      fireEvent.click(screen.getByRole('button', { name: 'Sell 1 Level (₽50)' }));

      // ₽1000 doesn't cover ₽1020, so nothing is paid and the modal stays open
      expect(playerById(debtorId).rubles).toBe(1000);
      expect(playerById(creditorId).rubles).toBe(200);
      expect(useGameStore.getState().turnPhase).toBe('resolving');
    });

    it('pays for a mortgage out of the State treasury (#335)', () => {
      useGameStore.setState({ stateTreasury: 500 });
      give(VORKUTA);
      renderModal(200);

      fireEvent.click(screen.getByRole('button', { name: 'Mortgage (₽30)' }));

      expect(useGameStore.getState().stateTreasury).toBe(470);
    });

    it('pays the debt automatically once selling the palace raises enough', () => {
      useGameStore.setState({ stateTreasury: 500 });
      give(SUNRISE, { level: 5 });
      renderModal(100, 'state');

      fireEvent.click(screen.getByRole('button', { name: 'Sell 1 Level (₽100)' }));

      expect(propertyAt(SUNRISE).collectivizationLevel).toBe(4);
      expect(playerById(debtorId).rubles).toBe(10);
      // The State pays ₽100 for the palace, then receives the ₽100 debt
      expect(useGameStore.getState().stateTreasury).toBe(500);
      expect(logged('Ann sold improvements on Kolkhoz Sunrise for ₽100')).toBe(true);
      expect(useGameStore.getState().pendingAction).toBeNull();
      expect(useGameStore.getState().turnPhase).toBe('post-turn');
    });

    it('mortgages a property once and keeps the modal open while still short', () => {
      give(VORKUTA);
      renderModal(200);

      fireEvent.click(screen.getByRole('button', { name: 'Mortgage (₽30)' }));

      expect(propertyAt(VORKUTA).mortgaged).toBe(true);
      expect(playerById(debtorId).rubles).toBe(40);
      expect(timesLogged('Ann mortgaged Camp Vorkuta for ₽30')).toBe(1);
      expect(useGameStore.getState().turnPhase).toBe('resolving');
      // Still short, and there is no manual pay button while short
      expect(screen.queryByRole('button', { name: /^Pay/ })).not.toBeInTheDocument();
    });

    it('credits a mortgage through the store only, without a second balance write', () => {
      give(VORKUTA);
      const original = useGameStore.getState().updatePlayer;
      const updatePlayer = vi.fn(original);
      useGameStore.setState({ updatePlayer });
      try {
        renderModal(200);

        fireEvent.click(screen.getByRole('button', { name: 'Mortgage (₽30)' }));

        // mortgageProperty writes the balance once; the modal adds no second write
        const rubleWrites = updatePlayer.mock.calls.filter(([, updates]) => 'rubles' in updates);
        expect(rubleWrites).toEqual([[debtorId, { rubles: 40 }]]);
      } finally {
        useGameStore.setState({ updatePlayer: original });
      }
    });

    it('pays a player creditor automatically once a mortgage raises enough', () => {
      give(VORKUTA);
      renderModal(35);

      fireEvent.click(screen.getByRole('button', { name: 'Mortgage (₽30)' }));

      expect(propertyAt(VORKUTA).mortgaged).toBe(true);
      expect(playerById(debtorId).rubles).toBe(5);
      expect(playerById(creditorId).rubles).toBe(235);
      expect(timesLogged('Ann mortgaged Camp Vorkuta for ₽30')).toBe(1);
      expect(logged('Ann paid ₽35 to Ben by liquidating assets')).toBe(true);
      expect(useGameStore.getState().turnPhase).toBe('post-turn');
    });
  });
});
