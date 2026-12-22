// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PendingActionHandler } from '../../components/modals/PendingActionHandler';
import { useGameStore } from '../../store/gameStore';
import type { PendingActionType } from '../../types/game';

const ANN = 'player-1';
const BEN = 'player-2';

const CAMP_VORKUTA = 1;
const REVOLUTIONARY_CONTRIBUTION = 4;
const MOSCOW_STATION = 5;
const ELECTRICITY_BOARD = 12;
const UNOWNED_PROPERTY = 3;

// resetGame() resets data but not actions, so restore the whole store (actions
// included) after each test: some tests swap store actions for spies.
const pristineState = useGameStore.getState();
afterEach(() => {
  vi.restoreAllMocks();
  useGameStore.setState(pristineState, true);
});

/** Stalin, then Ann (current player, in the Gulag) and Ben, who holds what Ann lands on. */
function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
  ]);
  for (const id of [CAMP_VORKUTA, MOSCOW_STATION, ELECTRICITY_BOARD]) {
    useGameStore.getState().setPropertyCustodian(id, BEN);
  }
  useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 1, turnPhase: 'resolving' });
}

function setPending(type: PendingActionType, data?: Record<string, unknown>) {
  useGameStore.setState({ pendingAction: data === undefined ? { type } : { type, data } });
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

interface DispatchCase {
  type: PendingActionType;
  /** Data that satisfies every guard for this action type. */
  data: Record<string, unknown>;
  /** Text that only the modal for this action renders. */
  heading: string | RegExp;
  /** Match `heading` against any text rather than a heading element. */
  plainText?: boolean;
  /** Extra store set-up the modal needs to render. */
  arrange?: () => void;
}

const DISPATCH_CASES: DispatchCase[] = [
  { type: 'property-purchase', data: { spaceId: UNOWNED_PROPERTY, playerId: ANN }, heading: 'STATE PROPERTY TRANSFER' },
  { type: 'quota-payment', data: { spaceId: CAMP_VORKUTA, payerId: ANN }, heading: 'PRODUCTIVITY QUOTA DUE' },
  { type: 'railway-fee', data: { spaceId: MOSCOW_STATION, payerId: ANN }, heading: 'TRANS-SIBERIAN RAILWAY' },
  {
    type: 'utility-fee',
    data: { spaceId: ELECTRICITY_BOARD, payerId: ANN, diceTotal: 7 },
    heading: 'MEANS OF PRODUCTION',
  },
  {
    type: 'tax-payment',
    data: { spaceId: REVOLUTIONARY_CONTRIBUTION, playerId: ANN },
    heading: 'Revolutionary Contribution',
  },
  {
    type: 'gulag-escape-choice',
    data: { playerId: ANN },
    heading: 'THE GULAG',
    arrange: () => { useGameStore.getState().updatePlayer(ANN, { inGulag: true, gulagTurns: 1 }); },
  },
  { type: 'voucher-request', data: { prisonerId: ANN }, heading: 'REQUEST VOUCHER' },
  { type: 'bribe-stalin', data: { playerId: ANN, reason: 'gulag-escape' }, heading: 'BRIBE THE GUARDS' },
  { type: 'inform-on-player', data: { informerId: ANN }, heading: /INFORM ON COMRADE/ },
  {
    type: 'liquidation-required',
    data: { playerId: ANN, amountOwed: 50, creditorId: BEN, reason: 'Railway fee' },
    heading: /LIQUIDATION REQUIRED/,
  },
  { type: 'breadline-contribution', data: { landingPlayerId: ANN }, heading: /^Breadline/ },
  { type: 'sickle-motherland-announcement', data: { playerId: ANN }, heading: 'Sickle Ability Requirement' },
  { type: 'bread-loaf-begging', data: { playerId: ANN }, heading: 'Starving - Must Beg' },
  { type: 'trade-offer', data: { proposerId: ANN }, heading: 'Propose Trade' },
  {
    type: 'trade-response',
    data: { tradeOfferId: 'trade-1' },
    heading: 'Trade Offer',
    arrange: () => {
      const items = { rubles: 0, properties: [], gulagCards: 0, favours: 0 };
      useGameStore.setState({
        activeTradeOffers: [{
          id: 'trade-1',
          fromPlayerId: ANN,
          toPlayerId: BEN,
          offering: { ...items, rubles: 100 },
          requesting: items,
          status: 'pending',
          timestamp: new Date(),
        }],
      });
    },
  },
  // The card opens face down, so its title only appears once revealed
  { type: 'draw-party-directive', data: { playerId: ANN }, heading: /has drawn a Party Directive card/, plainText: true },
  { type: 'draw-communist-test', data: { playerId: ANN }, heading: 'COMMUNIST TEST' },
  { type: 'write-confession', data: { prisonerId: ANN }, heading: /REHABILITATION CONFESSION/ },
  {
    type: 'review-confession',
    data: { confessionId: 'confession-1' },
    heading: /STALIN'S JUDGEMENT/,
    arrange: () => {
      useGameStore.setState({
        confessions: [{
          id: 'confession-1',
          prisonerId: ANN,
          confession: 'I hoarded grain',
          timestamp: new Date(),
          reviewed: false,
        }],
      });
    },
  },
  {
    type: 'siberian-camps-approval',
    data: { custodianId: BEN, targetPlayerId: ANN, custodianName: 'Ben', targetName: 'Ann' },
    heading: "STALIN'S APPROVAL",
  },
  {
    type: 'ministry-truth-approval',
    data: { custodianId: BEN, custodianName: 'Ben', newRule: 'Tanks may fly' },
    heading: "STALIN'S VETO POWER",
  },
  {
    type: 'kgb-test-preview',
    data: { difficulty: 'hard', question: 'Who wrote Das Kapital?', answer: 'Marx' },
    heading: 'KGB HEADQUARTERS - TEST PREVIEW',
  },
  {
    type: 'pravda-press-revote',
    data: { custodianName: 'Ben', decision: 'Ann is innocent' },
    heading: 'PRAVDA PRESS - PROPAGANDA SPREAD',
  },
];

/** Every way to fail a case's guard: no data at all, or any one required field missing. */
const INCOMPLETE_CASES: [PendingActionType, string, Record<string, unknown> | undefined][] =
  DISPATCH_CASES.flatMap(({ type, data }) => [
    [type, 'no data', undefined] as [PendingActionType, string, Record<string, unknown> | undefined],
    ...Object.keys(data).map((key): [PendingActionType, string, Record<string, unknown>] => {
      const partial = Object.fromEntries(Object.entries(data).filter(([k]) => k !== key));
      return [type, `no ${key}`, partial];
    }),
  ]);

describe('PendingActionHandler - dispatch', () => {
  beforeEach(setUpGame);

  it('renders nothing when there is no pending action', () => {
    const { container } = render(<PendingActionHandler />);
    expect(container).toBeEmptyDOMElement();
  });

  it('opens the STOY checkpoint for the current player', () => {
    setPending('stoy-pilfer');

    render(<PendingActionHandler />);

    expect(screen.getByText('STOY CHECKPOINT')).toBeInTheDocument();
    expect(screen.getByText(/Comrade Ann, you have landed/)).toBeInTheDocument();
  });

  it.each(DISPATCH_CASES.map((c) => [c.type, c] as const))('opens the %s modal', (_type, testCase) => {
    testCase.arrange?.();
    setPending(testCase.type, testCase.data);

    render(<PendingActionHandler />);

    const shown = testCase.plainText
      ? screen.getByText(testCase.heading)
      : screen.getByRole('heading', { name: testCase.heading });
    expect(shown).toBeInTheDocument();
  });

  it.each(INCOMPLETE_CASES)('renders nothing for %s with %s, leaving the action for the caller', (type, _label, data) => {
    setPending(type, data);

    const { container } = render(<PendingActionHandler />);

    expect(container).toBeEmptyDOMElement();
    expect(useGameStore.getState().pendingAction?.type).toBe(type);
  });

  it.each([
    ['siberian-camps-approval', 'targetPlayerId', { custodianId: BEN, targetPlayerId: 7, custodianName: 'Ben', targetName: 'Ann' }],
    ['ministry-truth-approval', 'newRule', { custodianId: BEN, custodianName: 'Ben', newRule: 42 }],
    ['kgb-test-preview', 'difficulty', { difficulty: 3, question: 'Q', answer: 'A' }],
    ['pravda-press-revote', 'decision', { custodianName: 'Ben', decision: false }],
  ] as const)('renders nothing for %s when %s is not text', (type, _field, data) => {
    setPending(type, data);

    const { container } = render(<PendingActionHandler />);

    expect(container).toBeEmptyDOMElement();
  });
});

describe('PendingActionHandler - closing a modal clears the pending action', () => {
  beforeEach(setUpGame);

  it('clears it once a tax is paid', () => {
    setPending('tax-payment', { spaceId: REVOLUTIONARY_CONTRIBUTION, playerId: ANN });
    render(<PendingActionHandler />);

    fireEvent.click(screen.getByRole('button', { name: /Flat Rate/ }));
    fireEvent.click(screen.getByRole('button', { name: 'NO AUDIT - Accept Payment' }));

    expect(useGameStore.getState().pendingAction).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Revolutionary Contribution' })).not.toBeInTheDocument();
  });

  it.each(['Acknowledged', 'Close'])('clears the KGB test preview with %s', (button) => {
    setPending('kgb-test-preview', { difficulty: 'hard', question: 'Who wrote Das Kapital?', answer: 'Marx' });
    render(<PendingActionHandler />);

    expect(screen.getByText(/Difficulty: HARD/)).toBeInTheDocument();
    expect(screen.getByText(/Answer: Marx/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: button }));

    expect(useGameStore.getState().pendingAction).toBeNull();
    expect(screen.queryByText(/KGB HEADQUARTERS/)).not.toBeInTheDocument();
  });

  it.each(['Acknowledged', 'Close'])('clears the Pravda Press re-vote with %s', (button) => {
    setPending('pravda-press-revote', { custodianName: 'Ben', decision: 'Ann is innocent' });
    render(<PendingActionHandler />);

    expect(screen.getByText(/Ben demands a re-vote on:/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: button }));

    expect(useGameStore.getState().pendingAction).toBeNull();
  });
});

describe('PendingActionHandler - drawing cards', () => {
  beforeEach(setUpGame);

  it('draws exactly one party directive card when the action opens', () => {
    const drawPartyDirective = vi.spyOn(useGameStore.getState(), 'drawPartyDirective');
    useGameStore.setState({ drawPartyDirective });
    setPending('draw-party-directive', { playerId: ANN });

    const { rerender } = render(<PendingActionHandler />);
    rerender(<PendingActionHandler />);

    expect(drawPartyDirective).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'REVEAL DIRECTIVE' }));
    expect(screen.getByRole('heading', { name: 'PARTY DIRECTIVE' })).toBeInTheDocument();
  });

  it('draws exactly one communist test question when the action opens', () => {
    const drawCommunistTest = vi.spyOn(useGameStore.getState(), 'drawCommunistTest');
    useGameStore.setState({ drawCommunistTest });
    setPending('draw-communist-test', { playerId: ANN });

    const { rerender } = render(<PendingActionHandler />);
    rerender(<PendingActionHandler />);

    expect(drawCommunistTest).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'COMMUNIST TEST' })).toBeInTheDocument();
  });
});

describe('PendingActionHandler - Stalin approvals', () => {
  beforeEach(setUpGame);

  const SIBERIAN = { custodianId: BEN, targetPlayerId: ANN, custodianName: 'Ben', targetName: 'Ann' };
  const MINISTRY = { custodianId: BEN, custodianName: 'Ben', newRule: 'Tanks may fly' };

  it('sends the target to the Gulag when Stalin approves the Siberian Camps request', () => {
    setPending('siberian-camps-approval', SIBERIAN);
    render(<PendingActionHandler />);

    expect(screen.getByText(/Ben wants to send Ann to the Gulag for "labour needs"/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    expect(player(ANN).inGulag).toBe(true);
    expect(player(BEN).hasUsedSiberianCampsGulag).toBe(true);
    expect(useGameStore.getState().pendingAction).toBeNull();
  });

  it('spares the target when Stalin denies the Siberian Camps request', () => {
    setPending('siberian-camps-approval', SIBERIAN);
    render(<PendingActionHandler />);

    fireEvent.click(screen.getByRole('button', { name: 'Deny' }));

    expect(player(ANN).inGulag).toBe(false);
    expect(player(BEN).hasUsedSiberianCampsGulag).toBe(false);
    expect(lastLogMessage()).toBe("Stalin denied Ben's request to send Ann to the Gulag");
    expect(useGameStore.getState().pendingAction).toBeNull();
  });

  it('records the rewrite when Stalin approves the Ministry of Truth request', () => {
    setPending('ministry-truth-approval', MINISTRY);
    render(<PendingActionHandler />);

    expect(screen.getByText(/Ben wants to rewrite a rule:/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    expect(player(BEN).hasUsedMinistryTruthRewrite).toBe(true);
    expect(lastLogMessage()).toBe('Ben used Ministry of Truth to rewrite a rule: "Tanks may fly"');
    expect(useGameStore.getState().pendingAction).toBeNull();
  });

  it('blocks the rewrite when Stalin vetoes the Ministry of Truth request', () => {
    setPending('ministry-truth-approval', MINISTRY);
    render(<PendingActionHandler />);

    fireEvent.click(screen.getByRole('button', { name: 'Veto' }));

    expect(player(BEN).hasUsedMinistryTruthRewrite).toBe(false);
    expect(lastLogMessage()).toBe("Stalin vetoed Ben's rule rewrite attempt");
    expect(useGameStore.getState().pendingAction).toBeNull();
  });

  it.each([
    ['siberian-camps-approval', 'Approve', SIBERIAN],
    ['siberian-camps-approval', 'Deny', SIBERIAN],
    ['ministry-truth-approval', 'Approve', MINISTRY],
    ['ministry-truth-approval', 'Veto', MINISTRY],
  ] as const)('ignores a %s %s click once the data has gone', (type, button, data) => {
    // A stale render can still hold the old buttons after another update strips the data
    const approveSiberian = vi.fn();
    const approveMinistry = vi.fn();
    useGameStore.setState({ approveSiberianCampsAbility: approveSiberian, approveMinistryTruthRewrite: approveMinistry });
    const action = { type, data: { ...data } as Record<string, unknown> | undefined };
    useGameStore.setState({ pendingAction: action });
    render(<PendingActionHandler />);
    const target = screen.getByRole('button', { name: button });

    action.data = undefined;
    fireEvent.click(target);

    expect(approveSiberian).not.toHaveBeenCalled();
    expect(approveMinistry).not.toHaveBeenCalled();
  });
});

describe('PendingActionHandler - STOY checkpoint follows the turn', () => {
  beforeEach(setUpGame);

  it('opens the STOY checkpoint for whichever player is current', () => {
    useGameStore.setState({ currentPlayerIndex: 2 });
    setPending('stoy-pilfer');

    render(<PendingActionHandler />);

    expect(screen.getByText(/Comrade Ben, you have landed/)).toBeInTheDocument();
  });
});
