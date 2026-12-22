// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { UtilityModal } from '../../components/modals/UtilityModal';
import { useGameStore } from '../../store/gameStore';

const ANN = 'player-1';
const BEN = 'player-2';

const ELECTRICITY_BOARD = 12;
const WATER_COLLECTIVE = 28;

/** Stalin, then Ann (paying) and Ben, who controls the Electricity Board. */
function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
  ]);
  useGameStore.getState().setPropertyCustodian(ELECTRICITY_BOARD, BEN);
  useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 1, turnPhase: 'resolving' });
}

function rubles(id: string): number | undefined {
  return useGameStore.getState().players.find((p) => p.id === id)?.rubles;
}

function lastLogMessage(): string | undefined {
  const log = useGameStore.getState().gameLog;
  return log.length > 0 ? log[log.length - 1].message : undefined;
}

function renderUtility(diceTotal: number, spaceId = ELECTRICITY_BOARD, payerId = ANN) {
  const onClose = vi.fn();
  const utils = render(
    <UtilityModal spaceId={spaceId} payerId={payerId} diceTotal={diceTotal} onClose={onClose} />
  );
  return { ...utils, onClose };
}

describe('UtilityModal - guards', () => {
  beforeEach(setUpGame);

  it('renders nothing for an unknown space', () => {
    expect(renderUtility(7, 999).container).toBeEmptyDOMElement();
  });

  it('renders nothing for an unknown payer', () => {
    expect(renderUtility(7, ELECTRICITY_BOARD, 'nobody').container).toBeEmptyDOMElement();
  });

  it('renders nothing for a utility with no controller', () => {
    expect(renderUtility(7, WATER_COLLECTIVE).container).toBeEmptyDOMElement();
  });

  it('renders nothing when the controller is not a known player', () => {
    useGameStore.getState().setPropertyCustodian(ELECTRICITY_BOARD, 'ghost');
    expect(renderUtility(7).container).toBeEmptyDOMElement();
  });
});

describe('UtilityModal - fees', () => {
  beforeEach(setUpGame);

  it('charges four times the dice for one utility and ends the turn', () => {
    useGameStore.getState().updatePlayer(BEN, { rank: 'commissar' });
    const { onClose } = renderUtility(7);

    expect(screen.getByRole('heading', { name: 'State Electricity Board' })).toBeInTheDocument();
    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    expect(screen.getByText('×4')).toBeInTheDocument();
    expect(screen.queryByText(/SUSPICIOUS ACTIVITY DETECTED/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'PAY ₽28' }));

    expect(rubles(ANN)).toBe(1472);
    expect(rubles(BEN)).toBe(1528);
    expect(lastLogMessage()).toBe(
      'Ann paid ₽28 to Ben for use of State Electricity Board (7 × 4)'
    );
    expect(useGameStore.getState().pendingAction).toBeNull();
    expect(useGameStore.getState().turnPhase).toBe('post-turn');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('charges ten times the dice when the controller holds both utilities', () => {
    useGameStore.getState().setPropertyCustodian(WATER_COLLECTIVE, BEN);
    renderUtility(5);

    expect(screen.getByText('2 of 2')).toBeInTheDocument();
    expect(screen.getByText('×10')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'PAY ₽50' }));

    expect(rubles(ANN)).toBe(1450);
    expect(rubles(BEN)).toBe(1550);
  });

  it('flags a Proletariat controlling a Means of Production as suspicious', () => {
    renderUtility(7);

    expect(screen.getByText('(proletariat)')).toBeInTheDocument();
    expect(screen.getByText(/SUSPICIOUS ACTIVITY DETECTED/)).toBeInTheDocument();
  });
});

describe('UtilityModal - insufficient funds', () => {
  beforeEach(setUpGame);

  it('sends a player who cannot pay to liquidation, owing the controller', () => {
    useGameStore.getState().updatePlayer(ANN, { rubles: 20 });
    const { onClose } = renderUtility(7);

    expect(screen.getByText(/INSUFFICIENT FUNDS/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'ACKNOWLEDGE DEBT' }));

    expect(useGameStore.getState().pendingAction).toEqual({
      type: 'liquidation-required',
      data: { playerId: ANN, amountOwed: 28, creditorId: BEN, reason: 'Utility fee for State Electricity Board' },
    });
    expect(rubles(ANN)).toBe(20);
    expect(rubles(BEN)).toBe(1500);
    expect(onClose).not.toHaveBeenCalled();
    expect(useGameStore.getState().turnPhase).toBe('resolving');
  });
});
