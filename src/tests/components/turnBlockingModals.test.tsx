// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { ReactElement } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useGameStore } from '../../store/gameStore';
import { BOARD_SPACES } from '../../data/spaces';
import { PropertyPurchaseModal } from '../../components/modals/PropertyPurchaseModal';
import { QuotaPaymentModal } from '../../components/modals/QuotaPaymentModal';
import { RailwayModal } from '../../components/modals/RailwayModal';
import { TaxModal } from '../../components/modals/TaxModal';
import { UtilityModal } from '../../components/modals/UtilityModal';
import StoyPilferModal from '../../components/modals/StoyPilferModal';
import { VoucherRequestModal } from '../../components/modals/VoucherRequestModal';
import { InformOnPlayerModal } from '../../components/modals/InformOnPlayerModal';
import { BribeStalinModal } from '../../components/modals/BribeStalinModal';

const ANN = 'player-1';
const BEN = 'player-2';

function firstSpaceId(match: (s: (typeof BOARD_SPACES)[number]) => boolean): number {
  const space = BOARD_SPACES.find(match);
  if (!space) throw new Error('board space missing');
  return space.id;
}

const PROPERTY_ID = firstSpaceId((s) => s.type === 'property');
const RAILWAY_ID = firstSpaceId((s) => s.type === 'railway');
const UTILITY_ID = firstSpaceId((s) => s.type === 'utility');
const TAX_ID = firstSpaceId((s) => s.type === 'tax');

/** Stalin, then Ann (current player) and Ben, who holds the property, railway and utility. */
function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
  ]);
  for (const id of [PROPERTY_ID, RAILWAY_ID, UTILITY_ID]) {
    useGameStore.getState().setPropertyCustodian(id, BEN);
  }
  useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 1, turnPhase: 'resolving' });
}

describe('Turn-blocking modals ignore backdrop clicks', () => {
  // Each of these must be resolved through its own buttons: closing it from the
  // backdrop would skip the payment and strand the turn in 'resolving'
  const modals: [string, (onClose: () => void) => ReactElement][] = [
    ['PropertyPurchaseModal', (onClose) => <PropertyPurchaseModal spaceId={firstSpaceId((s) => s.type === 'property' && s.id !== PROPERTY_ID)} playerId={ANN} onClose={onClose} />],
    ['QuotaPaymentModal', (onClose) => <QuotaPaymentModal spaceId={PROPERTY_ID} payerId={ANN} onClose={onClose} />],
    ['RailwayModal', (onClose) => <RailwayModal spaceId={RAILWAY_ID} payerId={ANN} onClose={onClose} />],
    ['UtilityModal', (onClose) => <UtilityModal spaceId={UTILITY_ID} payerId={ANN} diceTotal={7} onClose={onClose} />],
    ['TaxModal', (onClose) => <TaxModal spaceId={TAX_ID} playerId={ANN} onClose={onClose} />],
    ['StoyPilferModal', (onClose) => <StoyPilferModal playerId={ANN} onClose={onClose} />],
  ];

  beforeEach(setUpGame);

  it.each(modals)('%s stays open when the backdrop is clicked', (name, renderModal) => {
    const onClose = vi.fn();
    const { container } = render(renderModal(onClose));
    const backdrop = container.firstElementChild;
    if (backdrop === null) throw new Error(`${name} rendered nothing`);

    fireEvent.click(backdrop);

    expect(onClose).not.toHaveBeenCalled();
    expect(useGameStore.getState().turnPhase).toBe('resolving');
  });
});

describe('Gulag escape sub-options: Cancel returns to the escape choice', () => {
  // Prisoners have no Roll button, so a Cancel that only cleared the pending
  // action would leave them with nothing to press
  const subModals: [string, () => ReactElement][] = [
    ['VoucherRequestModal', () => <VoucherRequestModal prisonerId={ANN} />],
    ['InformOnPlayerModal', () => <InformOnPlayerModal informerId={ANN} />],
    ['BribeStalinModal', () => <BribeStalinModal playerId={ANN} reason="Gulag escape" />],
  ];

  beforeEach(() => {
    setUpGame();
    useGameStore.getState().updatePlayer(ANN, { inGulag: true, gulagTurns: 1 });
    useGameStore.setState({ turnPhase: 'pre-roll', pendingAction: { type: 'voucher-request', data: { playerId: ANN } } });
  });

  it.each(subModals)('%s Cancel reopens the Gulag escape choice', (_name, renderModal) => {
    render(renderModal());

    fireEvent.click(screen.getAllByRole('button', { name: /cancel/i })[0]);

    expect(useGameStore.getState().pendingAction).toEqual({
      type: 'gulag-escape-choice',
      data: { playerId: ANN },
    });
  });
});

describe('Gulag escape sub-options: a failed or pending attempt ends the turn', () => {
  // These used to leave the prisoner at 'pre-roll' with no button to press,
  // relying on the stranded-turn safety net to offer END TURN
  beforeEach(() => {
    vi.useFakeTimers();
    setUpGame();
    useGameStore.getState().updatePlayer(ANN, { inGulag: true, gulagTurns: 1 });
    useGameStore.setState({ turnPhase: 'pre-roll', pendingAction: { type: 'bribe-stalin', data: { playerId: ANN } } });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function expectTurnEndedAfter(ms: number) {
    expect(useGameStore.getState().turnPhase).toBe('pre-roll');
    act(() => { vi.advanceTimersByTime(ms); });
    expect(useGameStore.getState().pendingAction).toBeNull();
    expect(useGameStore.getState().turnPhase).toBe('post-turn');
  }

  it('a bribe left with Stalin', () => {
    render(<BribeStalinModal playerId={ANN} reason="gulag-escape" />);

    fireEvent.click(screen.getByRole('button', { name: 'Submit Bribe to Stalin' }));

    expect(useGameStore.getState().pendingBribes).toHaveLength(1);
    expectTurnEndedAfter(2000);
  });

  it('a voucher request the comrade declines', () => {
    render(<VoucherRequestModal prisonerId={ANN} />);

    fireEvent.click(screen.getByText('Ben'));
    fireEvent.click(screen.getByRole('button', { name: 'Request Voucher' }));
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }));

    expectTurnEndedAfter(2000);
  });

  it('an accusation Stalin finds innocent', () => {
    render(<InformOnPlayerModal informerId={ANN} />);

    fireEvent.click(screen.getByText('Ben'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hoarding grain' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Accusation' }));
    fireEvent.click(screen.getByRole('button', { name: 'Innocent' }));

    expectTurnEndedAfter(3000);
  });
});
