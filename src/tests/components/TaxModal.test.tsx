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
    // 350 + 400 base cost, plus ₽50 per improvement level (2 + 5 levels): the
    // shared wealth helper's figures (#347)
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
    expect(screen.getByText('₽1100')).toBeInTheDocument();
    expect(screen.getByText('₽2100')).toBeInTheDocument();
    // 15% of 2100
    expect(screen.getByText('₽315')).toBeInTheDocument();
    expect(screen.getByText('₽200')).toBeInTheDocument();
    expect(screen.queryByText('Debt owed:')).not.toBeInTheDocument();
    expect(screen.queryByText('PAY TAX')).not.toBeInTheDocument();
  });

  it('counts wealth as the shared helper does: mortgaged property at half, less debt (#347)', () => {
    useGameStore.getState().updatePlayer(ANN, { rubles: 1000 });
    grantProperties(ANN, [{ spaceId: STALINS_OFFICE, level: 0 }]);
    useGameStore.setState((state) => ({
      properties: state.properties.map((p) => (p.spaceId === STALINS_OFFICE ? { ...p, mortgaged: true } : p)),
    }));
    useGameStore.getState().updatePlayer(ANN, {
      debt: { id: 'debt-1', debtorId: ANN, creditorId: BEN, amount: 100, createdAtRound: 1, reason: 'rent' },
    });

    renderTax(REVOLUTIONARY_CONTRIBUTION);

    // 1000 rubles + 200 (400 mortgaged at 50%) - 100 debt
    expect(screen.getByText('Property values:').nextElementSibling).toHaveTextContent('₽200');
    expect(screen.getByText('Debt owed:').nextElementSibling).toHaveTextContent('-₽100');
    expect(screen.getByText('Total Wealth:').nextElementSibling).toHaveTextContent('₽1100');
    // 15% of 1100
    expect(screen.getByText('₽165')).toBeInTheDocument();
  });

  it('never asks a contribution below zero when debt outweighs wealth', () => {
    useGameStore.getState().updatePlayer(ANN, {
      rubles: 50,
      debt: { id: 'debt-1', debtorId: ANN, creditorId: BEN, amount: 500, createdAtRound: 1, reason: 'rent' },
    });

    renderTax(REVOLUTIONARY_CONTRIBUTION);

    // The breakdown adds up: ₽50 + ₽0 - ₽500
    expect(screen.getByText('Total Wealth:').nextElementSibling).toHaveTextContent('-₽450');
    expect(screen.getByText('15% of Total Wealth').nextElementSibling).toHaveTextContent('₽0');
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

describe('TaxModal - Revolutionary Contribution audit', () => {
  beforeEach(setUpGame);

  it('explains that the audit penalises the lower amount', () => {
    renderTax(REVOLUTIONARY_CONTRIBUTION);

    fireEvent.click(screen.getByRole('button', { name: /Flat Rate/ }));

    expect(screen.getByText(/If the player chose the lower amount/)).toBeInTheDocument();
  });

  it('charges the difference plus ₽50 when the flat rate was the lower amount', () => {
    // 15% of 1500 is ₽225, so the ₽200 flat rate is the lower amount
    const treasury = useGameStore.getState().stateTreasury;
    const { onClose } = renderTax(REVOLUTIONARY_CONTRIBUTION);

    fireEvent.click(screen.getByRole('button', { name: /Flat Rate/ }));
    fireEvent.click(screen.getByRole('button', { name: 'AUDIT - Verify Contribution' }));

    expect(player(ANN).rubles).toBe(1500 - 275);
    expect(useGameStore.getState().stateTreasury).toBe(treasury + 275);
    expect(lastLogMessage()).toBe(
      'Ann paid ₽275 Revolutionary Contribution (₽200 + ₽25 difference + ₽50 audit penalty)'
    );
    expectTurnResolved(onClose);
  });

  it('charges the difference plus ₽50 when 15% of wealth was the lower amount', () => {
    // 15% of 1000 is ₽150, below the ₽200 flat rate
    useGameStore.getState().updatePlayer(ANN, { rubles: 1000 });
    const { onClose } = renderTax(REVOLUTIONARY_CONTRIBUTION);

    fireEvent.click(screen.getByRole('button', { name: /15% of Total Wealth/ }));
    fireEvent.click(screen.getByRole('button', { name: 'AUDIT - Verify Contribution' }));

    expect(player(ANN).rubles).toBe(1000 - 250);
    expect(lastLogMessage()).toBe(
      'Ann paid ₽250 Revolutionary Contribution (₽150 + ₽50 difference + ₽50 audit penalty)'
    );
    expectTurnResolved(onClose);
  });

  it('accepts the higher amount without penalty when audited', () => {
    const treasury = useGameStore.getState().stateTreasury;
    const { onClose } = renderTax(REVOLUTIONARY_CONTRIBUTION);

    fireEvent.click(screen.getByRole('button', { name: /15% of Total Wealth/ }));
    fireEvent.click(screen.getByRole('button', { name: 'AUDIT - Verify Contribution' }));

    expect(player(ANN).rubles).toBe(1500 - 225);
    expect(useGameStore.getState().stateTreasury).toBe(treasury + 225);
    expect(lastLogMessage()).toBe('Ann paid ₽225 Revolutionary Contribution (audited - no penalty)');
    expectTurnResolved(onClose);
  });

  it('does not penalise either choice when both amounts are equal', () => {
    // 15% of 1334 rounds down to ₽200, matching the flat rate
    useGameStore.getState().updatePlayer(ANN, { rubles: 1334 });
    const { onClose } = renderTax(REVOLUTIONARY_CONTRIBUTION);

    fireEvent.click(screen.getByRole('button', { name: /Flat Rate/ }));
    fireEvent.click(screen.getByRole('button', { name: 'AUDIT - Verify Contribution' }));

    expect(player(ANN).rubles).toBe(1334 - 200);
    expect(lastLogMessage()).toBe('Ann paid ₽200 Revolutionary Contribution (audited - no penalty)');
    expectTurnResolved(onClose);
  });

  it('sends a player who cannot afford the audit penalty to liquidation', () => {
    // Wealth 100 + 400 = 500, so 15% is ₽75; the audit raises it to 75 + 125 + 50 = ₽250
    useGameStore.getState().updatePlayer(ANN, { rubles: 100 });
    grantProperties(ANN, [{ spaceId: STALINS_OFFICE, level: 0 }]);
    const { onClose } = renderTax(REVOLUTIONARY_CONTRIBUTION);

    fireEvent.click(screen.getByRole('button', { name: /15% of Total Wealth/ }));
    fireEvent.click(screen.getByRole('button', { name: 'AUDIT - Verify Contribution' }));

    expect(useGameStore.getState().pendingAction).toEqual({
      type: 'liquidation-required',
      data: {
        playerId: ANN,
        amountOwed: 250,
        creditorId: 'state',
        reason: 'Revolutionary Contribution with audit penalty',
      },
    });
    expect(player(ANN).rubles).toBe(100);
    expect(onClose).not.toHaveBeenCalled();
    expect(useGameStore.getState().turnPhase).toBe('resolving');
  });
});

describe('TaxModal - Bourgeois Decadence Tax', () => {
  beforeEach(setUpGame);

  it('charges ₽100 with no demotion when someone else is wealthier', () => {
    // Ben: 1000 + 350 base + 250 for a People's Palace (5 levels x ₽50) = 1600, more than Ann's 1500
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

  it('values a rival\'s mortgaged property at half when finding the wealthiest comrade (#347)', () => {
    // Ben: 1200 + 400 mortgaged at 50% = 1400, less than Ann's 1500. At full
    // base cost (TaxModal's old formula) Ben would have had 1600.
    useGameStore.getState().updatePlayer(BEN, { rubles: 1200 });
    grantProperties(BEN, [{ spaceId: STALINS_OFFICE, level: 0 }]);
    useGameStore.setState((state) => ({
      properties: state.properties.map((p) => (p.spaceId === STALINS_OFFICE ? { ...p, mortgaged: true } : p)),
    }));

    renderTax(BOURGEOIS_DECADENCE);

    expect(screen.getByText(/YOU ARE THE WEALTHIEST COMRADE/)).toBeInTheDocument();
  });

  it('ignores eliminated comrades, who keep their rubles, when finding the wealthiest', () => {
    useGameStore.getState().updatePlayer(BEN, { rubles: 5000, isEliminated: true });

    renderTax(BOURGEOIS_DECADENCE);

    expect(screen.getByText(/YOU ARE THE WEALTHIEST COMRADE/)).toBeInTheDocument();
  });

  it('charges the wealthiest comrade ₽200 and demotes them, ignoring Stalin and counting ties', () => {
    // Ben: 1050 + 400 base + 50 for level 1 = 1500, a tie with Ann
    useGameStore.getState().updatePlayer(BEN, { rubles: 1050 });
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

  describe('Red Star execution (#364)', () => {
    const CAT = 'player-3';

    /** Ann is a Red Star and the wealthiest; a fourth player keeps the game going once she is out. */
    function setUpRedStar(rank: 'partyMember' | 'commissar') {
      const store = useGameStore.getState();
      store.resetGame();
      store.initializePlayers([
        { name: 'Stalin', piece: null, isStalin: true },
        { name: 'Ann', piece: 'redStar', isStalin: false },
        { name: 'Ben', piece: 'tank', isStalin: false },
        { name: 'Cat', piece: 'hammer', isStalin: false },
      ]);
      useGameStore.setState({
        gamePhase: 'playing',
        currentPlayerIndex: 1,
        turnPhase: 'resolving',
        // PendingActionHandler shows TaxModal only while this is set
        pendingAction: { type: 'tax-payment', data: { spaceId: BOURGEOIS_DECADENCE, playerId: ANN } },
      });
      store.updatePlayer(ANN, { rank });
      store.updatePlayer(BEN, { rubles: 1000 });
      store.updatePlayer(CAT, { rubles: 1000 });
    }

    it('says so on screen when the demotion executes a Red Star Party Member, then resolves the turn', () => {
      setUpRedStar('partyMember');
      const { onClose } = renderTax(BOURGEOIS_DECADENCE);

      fireEvent.click(screen.getByRole('button', { name: 'PAY TAX & ACCEPT DEMOTION' }));

      expect(player(ANN).isEliminated).toBe(true);
      expect(screen.getByRole('alert')).toHaveTextContent(
        "☠ Ann's Red Star has fallen to Proletariat: executed and out of the game!"
      );
      expect(screen.queryByRole('button', { name: /PAY TAX/ })).not.toBeInTheDocument();
      // The notice stays up until the players have seen it: the pending action
      // that keeps PendingActionHandler showing the modal is still set
      expect(onClose).not.toHaveBeenCalled();
      expect(useGameStore.getState().pendingAction?.type).toBe('tax-payment');
      expect(useGameStore.getState().turnPhase).toBe('resolving');

      fireEvent.click(screen.getByRole('button', { name: 'CONTINUE' }));

      expectTurnResolved(onClose);
    });

    it('shows no notice when a Red Star is demoted from Commissar, which does not execute them', () => {
      setUpRedStar('commissar');
      const { onClose } = renderTax(BOURGEOIS_DECADENCE);

      fireEvent.click(screen.getByRole('button', { name: 'PAY TAX & ACCEPT DEMOTION' }));

      expect(player(ANN).rank).toBe('partyMember');
      expect(player(ANN).isEliminated).toBe(false);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expectTurnResolved(onClose);
    });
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
