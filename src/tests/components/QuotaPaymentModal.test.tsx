// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuotaPaymentModal } from '../../components/modals/QuotaPaymentModal';
import { useGameStore } from '../../store/gameStore';

const ANN = 'player-1';
const BEN = 'player-2';

const CAMP_VORKUTA = 1; // siberian, base quota 2
const KOLKHOZ_SUNRISE = 6; // collective, base quota 6
const TRACTOR_FACTORY = 11; // industrial, base quota 10
const POLITBURO_APARTMENTS = 31; // elite, base quota 26

/** Stalin, then Ann (paying) and Ben, who holds every property used here. */
function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
  ]);
  for (const id of [CAMP_VORKUTA, KOLKHOZ_SUNRISE, TRACTOR_FACTORY, POLITBURO_APARTMENTS]) {
    useGameStore.getState().setPropertyCustodian(id, BEN);
  }
  useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 1, turnPhase: 'resolving' });
}

function rubles(id: string): number | undefined {
  return useGameStore.getState().players.find((p) => p.id === id)?.rubles;
}

function logMessages(): string[] {
  return useGameStore.getState().gameLog.map((e) => e.message);
}

function renderQuota(spaceId: number, payerId = ANN) {
  const onClose = vi.fn();
  const utils = render(<QuotaPaymentModal spaceId={spaceId} payerId={payerId} onClose={onClose} />);
  return { ...utils, onClose };
}

describe('QuotaPaymentModal - guards', () => {
  beforeEach(setUpGame);

  it('renders nothing for an unknown space', () => {
    expect(renderQuota(999).container).toBeEmptyDOMElement();
  });

  it('renders nothing for an unknown payer', () => {
    expect(renderQuota(CAMP_VORKUTA, 'nobody').container).toBeEmptyDOMElement();
  });

  it('renders nothing for a property with no custodian', () => {
    useGameStore.getState().setPropertyCustodian(CAMP_VORKUTA, null);
    expect(renderQuota(CAMP_VORKUTA).container).toBeEmptyDOMElement();
  });

  it('renders nothing when the custodian is not a known player', () => {
    useGameStore.getState().setPropertyCustodian(CAMP_VORKUTA, 'ghost');
    expect(renderQuota(CAMP_VORKUTA).container).toBeEmptyDOMElement();
  });
});

describe('QuotaPaymentModal - paying the quota', () => {
  beforeEach(setUpGame);

  it('transfers the quota to the custodian and ends the turn', () => {
    const { onClose } = renderQuota(CAMP_VORKUTA);

    expect(screen.getByText('PRODUCTIVITY QUOTA DUE')).toBeInTheDocument();
    // The property card also names the custodian; the modal's own line comes last
    const custodianLabels = screen.getAllByText('Custodian:');
    expect(custodianLabels[custodianLabels.length - 1].nextElementSibling).toHaveTextContent('Ben');
    expect(screen.queryByText(/Collective Farm Rule/)).not.toBeInTheDocument();
    expect(screen.queryByText(/INSUFFICIENT FUNDS/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'PAY ₽2' }));

    expect(rubles(ANN)).toBe(1498);
    expect(rubles(BEN)).toBe(1502);
    expect(useGameStore.getState().pendingAction).toBeNull();
    expect(useGameStore.getState().turnPhase).toBe('post-turn');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('makes a Proletariat pay double and salute in the Party Elite District', () => {
    renderQuota(POLITBURO_APARTMENTS);

    expect(screen.getByText(/As a Proletariat, you must pay double quota and salute!/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'PAY ₽52' })).toBeInTheDocument();
  });

  it('charges a Party Member the normal Elite District quota with no salute', () => {
    useGameStore.getState().updatePlayer(ANN, { rank: 'partyMember' });
    renderQuota(POLITBURO_APARTMENTS);

    expect(screen.queryByText(/must pay double quota and salute/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'PAY ₽26' })).toBeInTheDocument();
  });
});

describe('QuotaPaymentModal - Collective Farm announcement', () => {
  beforeEach(setUpGame);

  it('spares the custodian the fine once they announce the harvest', () => {
    renderQuota(KOLKHOZ_SUNRISE);

    fireEvent.click(screen.getByRole('button', { name: 'Ben: "THE HARVEST IS BOUNTIFUL!"' }));

    expect(screen.queryByText(/Collective Farm Rule/)).not.toBeInTheDocument();
    expect(logMessages()).toContain('Ben announces: "The harvest is bountiful!"');

    fireEvent.click(screen.getByRole('button', { name: 'PAY ₽6' }));

    expect(rubles(BEN)).toBe(1506);
    expect(logMessages().some((m) => m.includes('fined'))).toBe(false);
  });

  it('fines the custodian ₽25 when the quota is paid before they announce', () => {
    renderQuota(KOLKHOZ_SUNRISE);
    expect(screen.getByText(/Collective Farm Rule/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'PAY ₽6' }));

    expect(rubles(BEN)).toBe(1500 - 25 + 6);
    expect(rubles(ANN)).toBe(1494);
    expect(logMessages()).toContain(
      'Ben fined ₽25 for failing to announce "The harvest is bountiful!" at their Collective Farm'
    );
  });

  it('does not fine a custodian who cannot cover the ₽25', () => {
    useGameStore.getState().updatePlayer(BEN, { rubles: 10 });
    renderQuota(KOLKHOZ_SUNRISE);

    fireEvent.click(screen.getByRole('button', { name: 'PAY ₽6' }));

    expect(rubles(BEN)).toBe(16);
    expect(logMessages().some((m) => m.includes('fined'))).toBe(false);
  });
});

describe('QuotaPaymentModal - insufficient funds', () => {
  beforeEach(setUpGame);

  it('conscripts a player who cannot pay at an Industrial Center, and they miss a turn', () => {
    useGameStore.getState().updatePlayer(ANN, { rubles: 5 });
    const { onClose } = renderQuota(TRACTOR_FACTORY);

    expect(screen.getByText(/You will be conscripted for labour/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'ACKNOWLEDGE DEBT' }));

    const ann = useGameStore.getState().players.find((p) => p.id === ANN);
    expect(ann?.skipNextTurn).toBe(true);
    expect(ann?.rubles).toBe(5);
    expect(rubles(BEN)).toBe(1500);
    expect(logMessages()).toContain('Ann cannot pay ₽10 - conscripted for labour! Will miss next turn.');
    expect(useGameStore.getState().pendingAction).toBeNull();
    expect(useGameStore.getState().turnPhase).toBe('post-turn');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('sends a player who cannot pay elsewhere to liquidation, owing the custodian', () => {
    useGameStore.getState().updatePlayer(ANN, { rubles: 1 });
    const { onClose } = renderQuota(CAMP_VORKUTA);

    expect(screen.getByText(/You will need to liquidate assets/)).toBeInTheDocument();
    expect(screen.queryByText(/conscripted for labour/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'ACKNOWLEDGE DEBT' }));

    expect(useGameStore.getState().pendingAction).toEqual({
      type: 'liquidation-required',
      data: { playerId: ANN, amountOwed: 2, creditorId: BEN, reason: 'Quota payment for Camp Vorkuta' },
    });
    expect(rubles(ANN)).toBe(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(useGameStore.getState().turnPhase).toBe('resolving');
  });
});
