// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RailwayModal } from '../../components/modals/RailwayModal';
import { useGameStore } from '../../store/gameStore';
import { PROPERTY_GROUPS } from '../../data/properties';

const ANN = 'player-1';
const BEN = 'player-2';

const STATIONS = PROPERTY_GROUPS.railroad.properties;
const MOSCOW_STATION = 5;

/** Stalin, then Ann (paying) and Ben, who controls the first `stationCount` stations. */
function setUpGame(stationCount: number) {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
  ]);
  for (const id of STATIONS.slice(0, stationCount)) {
    useGameStore.getState().setPropertyCustodian(id, BEN);
  }
  useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 1, turnPhase: 'resolving' });
}

function rubles(id: string): number | undefined {
  return useGameStore.getState().players.find((p) => p.id === id)?.rubles;
}

function lastLogMessage(): string | undefined {
  const log = useGameStore.getState().gameLog;
  return log.length > 0 ? log[log.length - 1].message : undefined;
}

function renderRailway(spaceId = MOSCOW_STATION, payerId = ANN) {
  const onClose = vi.fn();
  const utils = render(<RailwayModal spaceId={spaceId} payerId={payerId} onClose={onClose} />);
  return { ...utils, onClose };
}

describe('RailwayModal - guards', () => {
  beforeEach(() => { setUpGame(1); });

  it('renders nothing for an unknown space', () => {
    expect(renderRailway(999).container).toBeEmptyDOMElement();
  });

  it('renders nothing for an unknown payer', () => {
    expect(renderRailway(MOSCOW_STATION, 'nobody').container).toBeEmptyDOMElement();
  });

  it('renders nothing for a station with no controller', () => {
    useGameStore.getState().setPropertyCustodian(MOSCOW_STATION, null);
    expect(renderRailway().container).toBeEmptyDOMElement();
  });

  it('renders nothing when the controller is not a known player', () => {
    useGameStore.getState().setPropertyCustodian(MOSCOW_STATION, 'ghost');
    expect(renderRailway().container).toBeEmptyDOMElement();
  });
});

describe('RailwayModal - fees', () => {
  it('charges ₽50 for one station and logs it in the singular', () => {
    setUpGame(1);
    const { onClose } = renderRailway();

    expect(screen.getByRole('heading', { name: 'Moscow Station' })).toBeInTheDocument();
    expect(screen.getByText('1 of 4')).toBeInTheDocument();
    expect(screen.queryByText(/ALL STATIONS CONTROLLED/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'PAY ₽50' }));

    expect(rubles(ANN)).toBe(1450);
    expect(rubles(BEN)).toBe(1550);
    expect(lastLogMessage()).toBe('Ann paid ₽50 railway fee to Ben (1 station)');
    expect(useGameStore.getState().pendingAction).toBeNull();
    expect(useGameStore.getState().turnPhase).toBe('post-turn');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    [2, 100],
    [3, 150],
  ])('charges for %i stations at ₽%i and logs it in the plural', (count, fee) => {
    setUpGame(count);
    renderRailway();

    expect(screen.getByText(`${String(count)} of 4`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `PAY ₽${String(fee)}` }));

    expect(rubles(ANN)).toBe(1500 - fee);
    expect(lastLogMessage()).toBe(
      `Ann paid ₽${String(fee)} railway fee to Ben (${String(count)} stations)`
    );
  });

  it('charges ₽200 for all four and announces the Gulag power while it is unused', () => {
    setUpGame(4);
    renderRailway();

    expect(screen.getByText(/ALL STATIONS CONTROLLED/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'PAY ₽200' })).toBeInTheDocument();
  });

  it('stops announcing the Gulag power once the controller has used it', () => {
    setUpGame(4);
    useGameStore.getState().updatePlayer(BEN, { usedRailwayGulagPower: true });
    renderRailway();

    expect(screen.queryByText(/ALL STATIONS CONTROLLED/)).not.toBeInTheDocument();
  });
});

describe('RailwayModal - insufficient funds', () => {
  beforeEach(() => { setUpGame(1); });

  it('sends a player who cannot pay to liquidation, owing the controller', () => {
    useGameStore.getState().updatePlayer(ANN, { rubles: 10 });
    const { onClose } = renderRailway();

    expect(screen.getByText(/INSUFFICIENT FUNDS/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'ACKNOWLEDGE DEBT' }));

    expect(useGameStore.getState().pendingAction).toEqual({
      type: 'liquidation-required',
      data: { playerId: ANN, amountOwed: 50, creditorId: BEN, reason: 'Railway fee for Moscow Station' },
    });
    expect(rubles(ANN)).toBe(10);
    expect(rubles(BEN)).toBe(1500);
    expect(onClose).not.toHaveBeenCalled();
  });
});
