// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import StalinPanel from '../../components/stalin/StalinPanel';
import { useGameStore } from '../../store/gameStore';

// Stalin is player-0; Ann (player-1), Ben (player-2) and Cat (player-3) are comrades.
const ANN = 'player-1';
const BEN = 'player-2';
const CAT = 'player-3';

function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'sickle', isStalin: false },
    { name: 'Ben', piece: 'vodkaBottle', isStalin: false },
    { name: 'Cat', piece: 'ironCurtain', isStalin: false },
  ]);
  useGameStore.setState({ gamePhase: 'playing', stateTreasury: 4321, roundNumber: 7 });
}

function player(id: string) {
  const found = useGameStore.getState().players.find((p) => p.id === id);
  if (!found) throw new Error(`player ${id} missing`);
  return found;
}

function openSection(title: RegExp) {
  fireEvent.click(screen.getByText(title, { selector: 'h3' }));
}

function selects() {
  return screen.getAllByRole('combobox');
}

describe('StalinPanel - overview', () => {
  beforeEach(setUpGame);

  it('shows the State Treasury and the current round', () => {
    render(<StalinPanel />);

    expect(screen.getByText('₽4321')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
  });

  it('reports an empty Gulag and no pending bribes', () => {
    render(<StalinPanel />);

    expect(screen.getByText('No inmates currently')).toBeInTheDocument();
    expect(screen.getByText('No pending bribes')).toBeInTheDocument();
  });

  it('lists Gulag inmates with their sentence day, rubles and rank', () => {
    useGameStore.getState().updatePlayer(BEN, { inGulag: true, gulagTurns: 2, rubles: 250 });
    render(<StalinPanel />);

    expect(screen.queryByText('No inmates currently')).not.toBeInTheDocument();
    expect(screen.getByText('Ben')).toBeInTheDocument();
    expect(screen.getByText('Day 3')).toBeInTheDocument();
    expect(screen.getByText('₽250')).toBeInTheDocument();
    expect(screen.getByText('proletariat')).toBeInTheDocument();
  });
});

describe('StalinPanel - pending bribes', () => {
  beforeEach(setUpGame);

  it('accepting a Gulag escape bribe takes the money and frees the prisoner', () => {
    useGameStore.getState().updatePlayer(BEN, { inGulag: true, gulagTurns: 1 });
    useGameStore.getState().submitBribe(BEN, 200, 'gulag-escape');
    const treasuryBefore = useGameStore.getState().stateTreasury;
    render(<StalinPanel />);

    expect(screen.getByText('₽200')).toBeInTheDocument();
    expect(screen.getByText('gulag-escape')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '✓ ACCEPT' }));

    expect(player(BEN).inGulag).toBe(false);
    expect(player(BEN).rubles).toBe(1300);
    expect(useGameStore.getState().stateTreasury).toBe(treasuryBefore + 200);
    expect(useGameStore.getState().pendingBribes).toHaveLength(0);
    expect(screen.getByText('No pending bribes')).toBeInTheDocument();
  });

  it('rejecting a bribe confiscates the money but keeps the prisoner in the Gulag', () => {
    useGameStore.getState().updatePlayer(BEN, { inGulag: true, gulagTurns: 1 });
    useGameStore.getState().submitBribe(BEN, 150, 'gulag-escape');
    const treasuryBefore = useGameStore.getState().stateTreasury;
    render(<StalinPanel />);

    fireEvent.click(screen.getByRole('button', { name: '✗ REJECT' }));

    expect(player(BEN).inGulag).toBe(true);
    expect(player(BEN).rubles).toBe(1350);
    expect(useGameStore.getState().stateTreasury).toBe(treasuryBefore + 150);
    expect(useGameStore.getState().pendingBribes).toHaveLength(0);
  });

  it('still shows a bribe from a player who is no longer in the game, without a name', () => {
    useGameStore.setState({
      pendingBribes: [{ id: 'bribe-x', playerId: 'ghost', amount: 75, reason: 'favour', timestamp: new Date() }],
    });
    render(<StalinPanel />);

    expect(screen.getByText('₽75')).toBeInTheDocument();
    expect(screen.getByText('favour')).toBeInTheDocument();
  });
});

describe('StalinPanel - accordion', () => {
  beforeEach(setUpGame);

  it('starts with every section collapsed', () => {
    render(<StalinPanel />);

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getAllByText('▶')).toHaveLength(4);
  });

  it('opening one section closes the others, and clicking it again collapses it', () => {
    render(<StalinPanel />);

    openSection(/SEND TO GULAG/);
    expect(screen.getByPlaceholderText('Justification (required)')).toBeInTheDocument();
    expect(screen.getAllByText('▼')).toHaveLength(1);

    openSection(/AUDIT SYSTEM/);
    expect(screen.queryByPlaceholderText('Justification (required)')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'CONDUCT AUDIT' })).toBeInTheDocument();

    openSection(/AUDIT SYSTEM/);
    expect(screen.queryByRole('button', { name: 'CONDUCT AUDIT' })).not.toBeInTheDocument();
    expect(screen.getAllByText('▶')).toHaveLength(4);
  });
});

describe('StalinPanel - send to Gulag', () => {
  beforeEach(setUpGame);

  it('offers only free, living comrades as targets', () => {
    useGameStore.getState().updatePlayer(BEN, { inGulag: true });
    useGameStore.getState().updatePlayer(CAT, { isEliminated: true });
    render(<StalinPanel />);
    openSection(/SEND TO GULAG/);

    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Select a player...', 'Ann - proletariat - ₽1500']);
  });

  it('requires both a target and a non-blank justification', () => {
    render(<StalinPanel />);
    openSection(/SEND TO GULAG/);
    const button = screen.getByRole('button', { name: 'SEND TO GULAG' });

    expect(button).toBeDisabled();
    fireEvent.change(selects()[0], { target: { value: ANN } });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('Justification (required)'), { target: { value: '   ' } });
    expect(button).toBeDisabled();
  });

  it('sends the chosen comrade to the Gulag by decree and clears the form', () => {
    render(<StalinPanel />);
    openSection(/SEND TO GULAG/);

    fireEvent.change(selects()[0], { target: { value: ANN } });
    const textarea = screen.getByPlaceholderText('Justification (required)');
    fireEvent.change(textarea, { target: { value: '  Looked at me funny  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'SEND TO GULAG' }));

    expect(player(ANN).inGulag).toBe(true);
    expect(selects()[0]).toHaveValue('');
    expect(textarea).toHaveValue('');
    expect(screen.getByText('Day 1')).toBeInTheDocument();
  });
});

describe('StalinPanel - rank management', () => {
  beforeEach(setUpGame);

  it('labels the promotion with the next rank and promotes the comrade', () => {
    render(<StalinPanel />);
    openSection(/RANK MANAGEMENT/);

    expect(screen.getByRole('button', { name: 'PROMOTE TO ---' })).toBeDisabled();
    fireEvent.change(selects()[0], { target: { value: ANN } });
    fireEvent.click(screen.getByRole('button', { name: 'PROMOTE TO Party Member' }));

    expect(player(ANN).rank).toBe('partyMember');
    expect(selects()[0]).toHaveValue('');
    expect(screen.getByRole('button', { name: 'PROMOTE TO ---' })).toBeDisabled();
  });

  it('shows friendly rank names and MAX RANK for the Inner Circle', () => {
    useGameStore.getState().updatePlayer(ANN, { rank: 'innerCircle' });
    useGameStore.getState().updatePlayer(BEN, { rank: 'commissar' });
    render(<StalinPanel />);
    openSection(/RANK MANAGEMENT/);

    expect(screen.getAllByRole('option', { name: 'Ann - Inner Circle' })).toHaveLength(2);
    expect(screen.getAllByRole('option', { name: 'Ben - Commissar' })).toHaveLength(2);
    fireEvent.change(selects()[0], { target: { value: ANN } });
    expect(screen.getByRole('button', { name: 'PROMOTE TO MAX RANK' })).toBeEnabled();
    fireEvent.change(selects()[0], { target: { value: BEN } });
    expect(screen.getByRole('button', { name: 'PROMOTE TO Inner Circle' })).toBeEnabled();
  });

  it('shows no next rank once the selected comrade has left the game', () => {
    render(<StalinPanel />);
    openSection(/RANK MANAGEMENT/);
    fireEvent.change(selects()[0], { target: { value: ANN } });

    act(() => {
      useGameStore.setState({ players: useGameStore.getState().players.filter((p) => p.id !== ANN) });
    });

    expect(screen.getByRole('button', { name: /^PROMOTE TO\s*$/ })).toBeInTheDocument();
  });

  it('requires a justification before demoting, then demotes and clears the form', () => {
    useGameStore.getState().updatePlayer(BEN, { rank: 'commissar' });
    render(<StalinPanel />);
    openSection(/RANK MANAGEMENT/);
    const demote = screen.getByRole('button', { name: 'DEMOTE' });
    const textarea = screen.getByPlaceholderText('Justification (required for the record)');

    fireEvent.change(selects()[1], { target: { value: BEN } });
    expect(demote).toBeDisabled();
    fireEvent.change(textarea, { target: { value: '   ' } });
    expect(demote).toBeDisabled();
    fireEvent.change(textarea, { target: { value: 'Insufficient zeal' } });
    fireEvent.click(demote);

    expect(player(BEN).rank).toBe('partyMember');
    expect(selects()[1]).toHaveValue('');
    expect(textarea).toHaveValue('');
  });
});

describe('StalinPanel - special decrees', () => {
  beforeEach(setUpGame);

  it('launches the Great Purge once, then marks it as used', () => {
    render(<StalinPanel />);
    openSection(/SPECIAL DECREES/);

    fireEvent.click(screen.getByRole('button', { name: '☭ THE GREAT PURGE' }));

    expect(useGameStore.getState().greatPurgeUsed).toBe(true);
    expect(useGameStore.getState().activeGreatPurge?.isActive).toBe(true);
    expect(screen.getByRole('button', { name: '✓ GREAT PURGE USED' })).toBeDisabled();
  });

  it('initiates a Five-Year Plan with the default target and duration', () => {
    render(<StalinPanel />);
    openSection(/SPECIAL DECREES/);

    fireEvent.click(screen.getByRole('button', { name: 'INITIATE PLAN' }));

    expect(useGameStore.getState().activeFiveYearPlan?.target).toBe(1000);
    expect(screen.getByRole('button', { name: 'PLAN IN PROGRESS' })).toBeDisabled();
  });

  it('initiates a Five-Year Plan with an edited target and duration', () => {
    render(<StalinPanel />);
    openSection(/SPECIAL DECREES/);

    fireEvent.change(screen.getByPlaceholderText('Target ₽'), { target: { value: '99999' } });
    fireEvent.change(screen.getByPlaceholderText('Minutes'), { target: { value: '60' } });
    const before = Date.now();
    fireEvent.click(screen.getByRole('button', { name: 'INITIATE PLAN' }));

    const plan = useGameStore.getState().activeFiveYearPlan;
    expect(plan?.target).toBe(99999);
    expect(plan?.deadline.getTime()).toBeGreaterThanOrEqual(before + 60 * 60 * 1000);
  });

  it.each([
    ['a blank target', '', '10'],
    ['a zero target', '0', '10'],
    ['a target above ₽99999', '100000', '10'],
    ['a blank duration', '1000', ''],
    ['a zero duration', '1000', '0'],
    ['a duration above 60 minutes', '1000', '61'],
  ])('refuses to start a Five-Year Plan with %s', (_label, target, duration) => {
    render(<StalinPanel />);
    openSection(/SPECIAL DECREES/);

    fireEvent.change(screen.getByPlaceholderText('Target ₽'), { target: { value: target } });
    fireEvent.change(screen.getByPlaceholderText('Minutes'), { target: { value: duration } });
    fireEvent.click(screen.getByRole('button', { name: 'INITIATE PLAN' }));

    expect(useGameStore.getState().activeFiveYearPlan).toBeNull();
    expect(screen.getByRole('button', { name: 'INITIATE PLAN' })).toBeEnabled();
  });

  it('grants Hero of the Soviet Union to the chosen comrade and clears the selection', () => {
    render(<StalinPanel />);
    openSection(/SPECIAL DECREES/);
    const grant = screen.getByRole('button', { name: '⭐ GRANT HERO STATUS' });

    expect(grant).toBeDisabled();
    fireEvent.change(selects()[0], { target: { value: CAT } });
    fireEvent.click(grant);

    expect(useGameStore.getState().isHeroOfSovietUnion(CAT)).toBe(true);
    expect(selects()[0]).toHaveValue('');
    expect(grant).toBeDisabled();
  });
});

describe('StalinPanel - audit system', () => {
  beforeEach(setUpGame);

  it('needs a comrade selected before an audit can be conducted', () => {
    render(<StalinPanel />);
    openSection(/AUDIT SYSTEM/);

    expect(screen.getByRole('button', { name: 'CONDUCT AUDIT' })).toBeDisabled();
    expect(screen.queryByText(/AUDIT REPORT/)).not.toBeInTheDocument();
  });

  it('reports rank, rubles, property count and Gulag status for an ordinary piece', () => {
    useGameStore.getState().updatePlayer(ANN, { rank: 'partyMember', rubles: 640, properties: ['1', '3'] });
    render(<StalinPanel />);
    openSection(/AUDIT SYSTEM/);

    fireEvent.change(selects()[0], { target: { value: ANN } });
    fireEvent.click(screen.getByRole('button', { name: 'CONDUCT AUDIT' }));

    expect(screen.getByText('AUDIT REPORT: Ann')).toBeInTheDocument();
    const report = screen.getByText('AUDIT REPORT: Ann').parentElement;
    expect(report).toHaveTextContent('Rank: Party Member');
    expect(report).toHaveTextContent('Rubles: ₽640');
    expect(report).toHaveTextContent('Properties: 2');
    expect(report).toHaveTextContent('In Gulag: No');
    expect(screen.queryByText(/IRON CURTAIN PIECE/)).not.toBeInTheDocument();
  });

  it('hides the previous report when a different comrade is selected', () => {
    render(<StalinPanel />);
    openSection(/AUDIT SYSTEM/);

    fireEvent.change(selects()[0], { target: { value: ANN } });
    fireEvent.click(screen.getByRole('button', { name: 'CONDUCT AUDIT' }));
    fireEvent.change(selects()[0], { target: { value: BEN } });

    expect(screen.queryByText(/AUDIT REPORT/)).not.toBeInTheDocument();
  });

  it('exposes an Iron Curtain player whose claimed rubles do not match reality', () => {
    useGameStore.getState().updatePlayer(CAT, { rubles: 900, ironCurtainClaimedRubles: 200 });
    render(<StalinPanel />);
    openSection(/AUDIT SYSTEM/);

    fireEvent.change(selects()[0], { target: { value: CAT } });
    fireEvent.click(screen.getByRole('button', { name: 'CONDUCT AUDIT' }));

    expect(screen.getByText(/IRON CURTAIN PIECE/)).toBeInTheDocument();
    expect(screen.getByText(/Claimed Rubles: ₽200/)).toBeInTheDocument();
    expect(screen.getByText('DISCREPANCY DETECTED!')).toBeInTheDocument();
  });

  it('finds no discrepancy when an Iron Curtain player has told the truth', () => {
    useGameStore.getState().updatePlayer(CAT, { rubles: 900, ironCurtainClaimedRubles: 900 });
    render(<StalinPanel />);
    openSection(/AUDIT SYSTEM/);

    fireEvent.change(selects()[0], { target: { value: CAT } });
    fireEvent.click(screen.getByRole('button', { name: 'CONDUCT AUDIT' }));

    expect(screen.getByText(/IRON CURTAIN PIECE/)).toBeInTheDocument();
    expect(screen.queryByText('DISCREPANCY DETECTED!')).not.toBeInTheDocument();
  });

  it('shows the Gulag day when the audited comrade is imprisoned after the audit', () => {
    render(<StalinPanel />);
    openSection(/AUDIT SYSTEM/);
    fireEvent.change(selects()[0], { target: { value: ANN } });
    fireEvent.click(screen.getByRole('button', { name: 'CONDUCT AUDIT' }));

    act(() => {
      useGameStore.getState().updatePlayer(ANN, { inGulag: true, gulagTurns: 4 });
    });

    expect(screen.getByText('AUDIT REPORT: Ann').parentElement).toHaveTextContent('In Gulag: Yes (Day 5)');
  });

  it('drops the report if the audited comrade leaves the game', () => {
    render(<StalinPanel />);
    openSection(/AUDIT SYSTEM/);
    fireEvent.change(selects()[0], { target: { value: ANN } });
    fireEvent.click(screen.getByRole('button', { name: 'CONDUCT AUDIT' }));

    act(() => {
      useGameStore.setState({ players: useGameStore.getState().players.filter((p) => p.id !== ANN) });
    });

    expect(screen.queryByText(/AUDIT REPORT/)).not.toBeInTheDocument();
  });
});
