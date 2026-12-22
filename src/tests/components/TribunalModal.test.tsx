// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { TribunalModal } from '../../components/modals/TribunalModal';
import { useGameStore } from '../../store/gameStore';
import type { ActiveTribunal } from '../../types/game';

// Stalin is player-0. Ann accuses Ben; Cat and Dan are potential witnesses.
const ANN = 'player-1';
const BEN = 'player-2';
const CAT = 'player-3';
const DAN = 'player-4';

function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'sickle', isStalin: false },
    { name: 'Ben', piece: 'vodkaBottle', isStalin: false },
    { name: 'Cat', piece: 'ironCurtain', isStalin: false },
    { name: 'Dan', piece: 'redStar', isStalin: false },
  ]);
  useGameStore.setState({ gamePhase: 'playing' });
}

function openTribunal(overrides: Partial<ActiveTribunal> = {}) {
  useGameStore.getState().initiateDenouncement(ANN, BEN, 'Hoarding resources');
  const tribunal = useGameStore.getState().activeTribunal;
  if (!tribunal) throw new Error('tribunal not opened');
  useGameStore.setState({ activeTribunal: { ...tribunal, ...overrides } });
}

function player(id: string) {
  const found = useGameStore.getState().players.find((p) => p.id === id);
  if (!found) throw new Error(`player ${id} missing`);
  return found;
}

function guiltyButton() {
  return screen.getByRole('button', { name: /^GUILTY/ });
}

describe('TribunalModal - visibility and case details', () => {
  beforeEach(setUpGame);

  it('renders nothing when no tribunal is in session', () => {
    const { container } = render(<TribunalModal />);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows the accuser, the accused and the crime', () => {
    openTribunal();
    render(<TribunalModal />);

    expect(screen.getByText('Ann')).toBeInTheDocument();
    expect(screen.getByText('Ben')).toBeInTheDocument();
    expect(screen.getByText('"Hoarding resources"')).toBeInTheDocument();
  });

  it.each([
    [0, 'No witnesses required'],
    [2, 'Requires 2 witness(es)'],
    ['unanimous' as const, 'Requires unanimous player agreement'],
  ])('describes a witness requirement of %s', (required, text) => {
    openTribunal({ requiredWitnesses: required });
    render(<TribunalModal />);

    expect(screen.getByText(text)).toBeInTheDocument();
  });
});

describe('TribunalModal - phases', () => {
  beforeEach(setUpGame);

  it('opens with the accusation, addressing the accuser by name', () => {
    openTribunal();
    render(<TribunalModal />);

    expect(screen.getByText('Accusation')).toBeInTheDocument();
    expect(screen.getByText(/Ann, you have 30 seconds to verbally present your case against Ben/)).toBeInTheDocument();
  });

  it('falls back to generic titles when the parties are no longer in the game', () => {
    openTribunal({ accuserId: 'ghost-a', accusedId: 'ghost-b' });
    render(<TribunalModal />);

    expect(screen.getByText(/Accuser, you have 30 seconds to verbally present your case against Accused/)).toBeInTheDocument();
    act(() => { useGameStore.getState().advanceTribunalPhase(); });
    expect(screen.getByText(/Accused, you have 30 seconds to verbally defend yourself/)).toBeInTheDocument();
  });

  it('steps through defence, witnesses and judgement as Stalin advances', () => {
    openTribunal();
    render(<TribunalModal />);

    fireEvent.click(screen.getByRole('button', { name: 'START DEFENCE' }));
    expect(useGameStore.getState().activeTribunal?.phase).toBe('defence');
    expect(screen.getByText(/Ben, you have 30 seconds to verbally defend yourself/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'CALL WITNESSES' }));
    expect(useGameStore.getState().activeTribunal?.phase).toBe('witnesses');
    expect(screen.getByText(/Witnesses may now speak for 15 seconds each/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'PROCEED TO JUDGEMENT' }));
    expect(useGameStore.getState().activeTribunal?.phase).toBe('judgement');
    expect(screen.getByText('Stalin must now render judgement.')).toBeInTheDocument();
    expect(screen.getByText("STALIN'S JUDGEMENT")).toBeInTheDocument();
  });
});

describe('TribunalModal - countdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setUpGame();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts down from 30 seconds and stops at zero', () => {
    openTribunal();
    render(<TribunalModal />);

    expect(screen.getByText('30s')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText('29s')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(40_000); });
    expect(screen.getByText('0s')).toBeInTheDocument();
  });

  it('turns the clock red in the last ten seconds', () => {
    openTribunal();
    render(<TribunalModal />);

    expect(screen.getByText('30s').style.color).toBe('var(--color-propaganda-black)');
    act(() => { vi.advanceTimersByTime(20_000); });
    expect(screen.getByText('10s').style.color).toBe('var(--color-blood-burgundy)');
  });

  it('gives witnesses 15 seconds and restarts the clock on each phase', () => {
    openTribunal();
    render(<TribunalModal />);
    act(() => { vi.advanceTimersByTime(5000); });

    fireEvent.click(screen.getByRole('button', { name: 'START DEFENCE' }));
    expect(screen.getByText('30s')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'CALL WITNESSES' }));
    expect(screen.getByText('15s')).toBeInTheDocument();
  });

  it('shows no clock during judgement', () => {
    openTribunal({ phase: 'judgement' });
    render(<TribunalModal />);

    expect(screen.queryByText(/^\d+s$/)).not.toBeInTheDocument();
  });
});

describe('TribunalModal - witnesses', () => {
  beforeEach(setUpGame);

  it('lists eligible witnesses, excluding the parties, Stalin and imprisoned or eliminated players', () => {
    useGameStore.getState().updatePlayer(DAN, { inGulag: true });
    openTribunal({ phase: 'witnesses' });
    render(<TribunalModal />);

    expect(screen.getByRole('button', { name: 'Cat ✓ Accuser' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cat ✓ Accused' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Dan ✓/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ann ✓|Ben ✓|Stalin ✓/ })).not.toBeInTheDocument();
    expect(screen.getAllByText('No witnesses yet')).toHaveLength(2);
  });

  it('records testimony for each side and removes those witnesses from the eligible list', () => {
    openTribunal({ phase: 'witnesses' });
    render(<TribunalModal />);

    fireEvent.click(screen.getByRole('button', { name: 'Cat ✓ Accuser' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dan ✓ Accused' }));

    const tribunal = useGameStore.getState().activeTribunal;
    expect(tribunal?.witnessesFor).toEqual([CAT]);
    expect(tribunal?.witnessesAgainst).toEqual([DAN]);
    expect(screen.getByText('WITNESSES FOR ACCUSER (1)')).toBeInTheDocument();
    expect(screen.getByText('WITNESSES FOR ACCUSED (1)')).toBeInTheDocument();
    expect(screen.queryByText('No witnesses yet')).not.toBeInTheDocument();
    expect(screen.queryByText('ELIGIBLE WITNESSES:')).not.toBeInTheDocument();
  });

  it('still lists testimony from a witness who has since left the game', () => {
    openTribunal({ phase: 'witnesses', witnessesFor: ['ghost'], witnessesAgainst: ['ghost-2'] });
    render(<TribunalModal />);

    expect(screen.getByText('WITNESSES FOR ACCUSER (1)')).toBeInTheDocument();
    expect(screen.getByText('WITNESSES FOR ACCUSED (1)')).toBeInTheDocument();
  });
});

describe('TribunalModal - witness requirement at judgement', () => {
  beforeEach(setUpGame);

  it('allows a guilty verdict with no warning when no witnesses are required', () => {
    openTribunal({ phase: 'judgement', requiredWitnesses: 0 });
    render(<TribunalModal />);

    expect(screen.queryByText(/WITNESS REQUIREMENT NOT MET/)).not.toBeInTheDocument();
    expect(guiltyButton()).toBeEnabled();
  });

  it('blocks a guilty verdict until enough witnesses back the accuser', () => {
    openTribunal({ phase: 'judgement', requiredWitnesses: 2, witnessesFor: [CAT] });
    render(<TribunalModal />);

    expect(screen.getByText(/WITNESS REQUIREMENT NOT MET/)).toBeInTheDocument();
    expect(screen.getByText('Need 2 witness(es) for accuser, currently have 1')).toBeInTheDocument();
    expect(guiltyButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: /^INNOCENT/ })).toBeEnabled();
  });

  it('allows a guilty verdict once the numeric requirement is met', () => {
    openTribunal({ phase: 'judgement', requiredWitnesses: 2, witnessesFor: [CAT, DAN] });
    render(<TribunalModal />);

    expect(screen.queryByText(/WITNESS REQUIREMENT NOT MET/)).not.toBeInTheDocument();
    expect(guiltyButton()).toBeEnabled();
  });

  it('demands unanimous agreement when only some eligible players back the accuser', () => {
    openTribunal({ phase: 'judgement', requiredWitnesses: 'unanimous', witnessesFor: [CAT] });
    render(<TribunalModal />);

    expect(screen.getByText('Need unanimous agreement from all players')).toBeInTheDocument();
    expect(guiltyButton()).toBeDisabled();
  });

  it('allows a guilty verdict when every eligible player backs the accuser', () => {
    openTribunal({ phase: 'judgement', requiredWitnesses: 'unanimous', witnessesFor: [CAT, DAN] });
    render(<TribunalModal />);

    expect(guiltyButton()).toBeEnabled();
  });

  it('cannot reach unanimity when there are no eligible players at all', () => {
    useGameStore.getState().updatePlayer(CAT, { isEliminated: true });
    useGameStore.getState().updatePlayer(DAN, { inGulag: true });
    openTribunal({ phase: 'judgement', requiredWitnesses: 'unanimous' });
    render(<TribunalModal />);

    expect(guiltyButton()).toBeDisabled();
  });
});

describe('TribunalModal - verdicts', () => {
  beforeEach(setUpGame);

  it('GUILTY sends the accused to the Gulag, demotes them, pays the accuser and closes the tribunal', () => {
    useGameStore.getState().updatePlayer(BEN, { rank: 'partyMember' });
    openTribunal({ phase: 'judgement', requiredWitnesses: 0 });
    const { container } = render(<TribunalModal />);

    fireEvent.click(guiltyButton());

    expect(player(BEN).inGulag).toBe(true);
    expect(player(BEN).rank).toBe('proletariat');
    expect(player(ANN).rubles).toBe(1600);
    expect(useGameStore.getState().activeTribunal).toBeNull();
    expect(container).toBeEmptyDOMElement();
  });

  it('INNOCENT costs the accuser one rank', () => {
    useGameStore.getState().updatePlayer(ANN, { rank: 'commissar' });
    openTribunal({ phase: 'judgement' });
    render(<TribunalModal />);

    fireEvent.click(screen.getByRole('button', { name: /^INNOCENT/ }));

    expect(player(ANN).rank).toBe('partyMember');
    expect(player(BEN).inGulag).toBe(false);
    expect(useGameStore.getState().activeTribunal).toBeNull();
  });

  it('BOTH GUILTY sends accuser and accused to the Gulag', () => {
    openTribunal({ phase: 'judgement' });
    render(<TribunalModal />);

    fireEvent.click(screen.getByRole('button', { name: /^BOTH GUILTY/ }));

    expect(player(ANN).inGulag).toBe(true);
    expect(player(BEN).inGulag).toBe(true);
  });

  it('INSUFFICIENT EVIDENCE leaves the accused free but under suspicion', () => {
    openTribunal({ phase: 'judgement' });
    render(<TribunalModal />);

    fireEvent.click(screen.getByRole('button', { name: /^INSUFFICIENT EVIDENCE/ }));

    expect(player(BEN).inGulag).toBe(false);
    expect(player(BEN).underSuspicion).toBe(true);
    expect(useGameStore.getState().activeTribunal).toBeNull();
  });
});
