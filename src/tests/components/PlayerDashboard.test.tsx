// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import PlayerDashboard from '../../components/player/PlayerDashboard';
import { useGameStore } from '../../store/gameStore';
import { STRANDED_TURN_DELAY_MS } from '../../hooks/useStrandedTurn';
import type { Player, TurnPhase } from '../../types/game';

function playerByName(name: string): Player {
  const player = useGameStore.getState().players.find((p) => p.name === name);
  if (!player) throw new Error(`player ${name} missing`);
  return player;
}

function update(name: string, updates: Partial<Player>) {
  useGameStore.getState().updatePlayer(playerByName(name).id, updates);
}

function cardFor(name: string): HTMLElement {
  const card = screen.getByText(name, { selector: '.player-name' }).closest('.player-card');
  if (!(card instanceof HTMLElement)) throw new Error(`card for ${name} missing`);
  return card;
}

function setPhase(turnPhase: TurnPhase) {
  useGameStore.setState({ turnPhase });
}

beforeEach(() => {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
    { name: 'Cat', piece: 'ironCurtain', isStalin: false },
    { name: 'Dan', piece: 'sickle', isStalin: false },
  ]);
  store.initializeProperties();
  useGameStore.setState({ gamePhase: 'playing', turnPhase: 'pre-roll', pendingAction: null });
});

describe('PlayerDashboard - player cards', () => {
  it('shows a card for every player except Stalin', () => {
    render(<PlayerDashboard />);

    expect(screen.getAllByText(/^(Ann|Ben|Cat|Dan)$/, { selector: '.player-name' })).toHaveLength(4);
    expect(screen.queryByText('Stalin', { selector: '.player-name' })).not.toBeInTheDocument();
  });

  it('marks only the current player as CURRENT', () => {
    render(<PlayerDashboard />);

    expect(within(cardFor('Ann')).getByText('CURRENT')).toBeInTheDocument();
    expect(cardFor('Ann')).toHaveClass('current-player');
    expect(screen.getAllByText('CURRENT')).toHaveLength(1);
    expect(cardFor('Ben')).not.toHaveClass('current-player');
  });

  it('assigns each player a distinct ownership colour', () => {
    render(<PlayerDashboard />);

    const colourOf = (name: string) =>
      within(cardFor(name)).getByTitle(`${name}'s ownership color`).style.backgroundColor;
    expect(colourOf('Ann')).toBe('rgb(28, 58, 95)');
    expect(colourOf('Ben')).toBe('rgb(34, 139, 34)');
  });

  it.each([
    ['proletariat', 'Proletariat', 1],
    ['partyMember', 'Party Member', 2],
    ['commissar', 'Commissar', 3],
    ['innerCircle', 'Inner Circle', 4],
  ] as const)('shows the %s rank by name and filled stars', (rank, label, filled) => {
    update('Ben', { rank });
    render(<PlayerDashboard />);

    const card = cardFor('Ben');
    expect(within(card).getByText(label)).toBeInTheDocument();
    expect(card.querySelectorAll('.rank-star.filled')).toHaveLength(filled);
    expect(card.querySelectorAll('.rank-star.empty')).toHaveLength(4 - filled);
  });

  it('shows rubles and property counts', () => {
    update('Ben', { rubles: 777, properties: ['1', '3'] });
    render(<PlayerDashboard />);

    const card = cardFor('Ben');
    expect(within(card).getByText('₽777')).toBeInTheDocument();
    expect(within(card).getByText('2')).toBeInTheDocument();
  });

  it("hides an Iron Curtain player's rubles from everyone else", () => {
    update('Cat', { rubles: 999 });
    render(<PlayerDashboard />);

    expect(within(cardFor('Cat')).getByText('₽???')).toHaveAttribute('title', 'Iron Curtain: Money is hidden');
    expect(screen.queryByText('₽999')).not.toBeInTheDocument();
  });

  it('shows the Iron Curtain player their own rubles on their turn', () => {
    update('Cat', { rubles: 999 });
    useGameStore.setState({ currentPlayerIndex: 3 });
    render(<PlayerDashboard />);

    expect(within(cardFor('Cat')).getByText('₽999')).toBeInTheDocument();
    expect(screen.queryByText('₽???')).not.toBeInTheDocument();
  });

  it('lists a Free from Gulag card only for players who hold one', () => {
    update('Ben', { hasFreeFromGulagCard: true });
    render(<PlayerDashboard />);

    expect(within(cardFor('Ben')).getByText(/Free from Gulag Card/)).toBeInTheDocument();
    expect(within(cardFor('Ann')).queryByText(/Free from Gulag Card/)).not.toBeInTheDocument();
  });

  it('shows status, imprisonment badge and sentence for each player', () => {
    update('Ben', { inGulag: true, gulagTurns: 2 });
    update('Cat', { isEliminated: true });
    render(<PlayerDashboard />);

    const ben = cardFor('Ben');
    expect(ben).toHaveClass('in-gulag');
    expect(within(ben).getByText('IMPRISONED')).toBeInTheDocument();
    expect(within(ben).getByText('⛓️')).toBeInTheDocument();
    expect(within(ben).getByText('In Gulag')).toHaveClass('status-in-gulag');
    expect(within(ben).getByText('Day 3 of ???')).toBeInTheDocument();

    expect(within(cardFor('Cat')).getByText('Eliminated')).toHaveClass('status-eliminated');

    const ann = cardFor('Ann');
    expect(within(ann).getByText('In Play')).toHaveClass('status-in-play');
    expect(within(ann).queryByText('IMPRISONED')).not.toBeInTheDocument();
    expect(within(ann).queryByText(/SENTENCE/)).not.toBeInTheDocument();
  });

  it('shows the piece icon and ability panel, or a placeholder for a player with no piece', () => {
    update('Ben', { piece: null });
    render(<PlayerDashboard />);

    expect(within(cardFor('Ann')).getByText('The Hammer')).toBeInTheDocument();
    const ben = cardFor('Ben');
    expect(within(ben).getByText('?')).toBeInTheDocument();
    expect(ben.querySelector('.piece-ability-indicator')).toBeNull();
  });
});

describe('PlayerDashboard - current player actions', () => {
  it('offers property actions before rolling, but not to other players', () => {
    render(<PlayerDashboard />);

    const ann = cardFor('Ann');
    expect(within(ann).getByRole('button', { name: /DENOUNCE/ })).toBeEnabled();
    expect(within(ann).getByRole('button', { name: /PROPOSE TRADE/ })).toBeEnabled();
    expect(within(cardFor('Ben')).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'END TURN' })).not.toBeInTheDocument();
  });

  it('disables managing and improving until the player has properties and a full colour group', () => {
    render(<PlayerDashboard />);

    const manage = screen.getByRole('button', { name: /MANAGE PROPERTIES/ });
    const improve = screen.getByRole('button', { name: /IMPROVE/ });
    expect(manage).toBeDisabled();
    expect(manage).toHaveAttribute('title', 'No properties to manage');
    expect(improve).toBeDisabled();
    expect(improve).toHaveAttribute('title', 'Need complete color group to improve');
  });

  it('enables managing with one property but improving only with the whole group', () => {
    update('Ann', { properties: ['1'] });
    const { unmount } = render(<PlayerDashboard />);

    expect(screen.getByRole('button', { name: /MANAGE PROPERTIES/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /IMPROVE/ })).toBeDisabled();
    unmount();

    update('Ann', { properties: ['1', '3'] });
    render(<PlayerDashboard />);
    const improve = screen.getByRole('button', { name: /IMPROVE/ });
    expect(improve).toBeEnabled();
    expect(improve).toHaveAttribute('title', 'Improve your properties');
  });

  it('opens and closes the property management modal', () => {
    update('Ann', { properties: ['1'] });
    render(<PlayerDashboard />);

    fireEvent.click(screen.getByRole('button', { name: /MANAGE PROPERTIES/ }));
    expect(screen.getByText('PROPERTY MANAGEMENT')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'CLOSE' }));
    expect(screen.queryByText('PROPERTY MANAGEMENT')).not.toBeInTheDocument();
  });

  it('opens and closes the improvement modal', () => {
    update('Ann', { properties: ['1', '3'] });
    render(<PlayerDashboard />);

    fireEvent.click(screen.getByRole('button', { name: /IMPROVE/ }));
    expect(screen.getByText('PROPERTY COLLECTIVIZATION')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'CLOSE' }));
    expect(screen.queryByText('PROPERTY COLLECTIVIZATION')).not.toBeInTheDocument();
  });

  it('opens and closes the trade proposal modal', () => {
    const { container } = render(<PlayerDashboard />);

    fireEvent.click(screen.getByRole('button', { name: /PROPOSE TRADE/ }));
    expect(screen.getByText('Propose Trade')).toBeInTheDocument();

    // The trade modal has no cancel button until a partner is chosen; close via its backdrop
    const overlay = container.querySelector('.player-dashboard')?.lastElementChild;
    if (!(overlay instanceof HTMLElement)) throw new Error('trade overlay missing');
    fireEvent.click(overlay);
    expect(screen.queryByText('Propose Trade')).not.toBeInTheDocument();
  });

  it('opens and closes the denounce modal', () => {
    render(<PlayerDashboard />);

    fireEvent.click(screen.getByRole('button', { name: /DENOUNCE/ }));
    expect(screen.getByText('⚖️ DENOUNCE A COMRADE ⚖️')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('⚖️ DENOUNCE A COMRADE ⚖️')).not.toBeInTheDocument();
  });

  it('keeps property actions available after the turn but hides them while imprisoned', () => {
    setPhase('post-turn');
    const { unmount } = render(<PlayerDashboard />);
    expect(screen.getByRole('button', { name: /DENOUNCE/ })).toBeInTheDocument();
    unmount();

    update('Ann', { inGulag: true });
    render(<PlayerDashboard />);
    expect(screen.queryByRole('button', { name: /DENOUNCE/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'END TURN' })).toBeInTheDocument();
  });

  it('hides property actions while the dice are rolling', () => {
    setPhase('rolling');
    render(<PlayerDashboard />);

    expect(screen.queryByRole('button', { name: /DENOUNCE/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'FINISH MOVING' })).not.toBeInTheDocument();
  });
});

describe('PlayerDashboard - piece abilities', () => {
  it('lets the Tank requisition ₽50 from an active player once per lap', () => {
    update('Ann', { piece: 'tank', rubles: 100 });
    update('Dan', { isEliminated: true });
    update('Cat', { rubles: 300 });
    render(<PlayerDashboard />);

    fireEvent.click(screen.getByRole('button', { name: /REQUISITION ₽50/ }));
    expect(screen.getByText('🚛 TANK REQUISITION')).toBeInTheDocument();

    // Neither the Tank itself, Stalin nor eliminated players can be targeted
    const targets = screen.getAllByRole('button', { name: / - ₽/ }).map((b) => b.textContent);
    expect(targets).toEqual(['Ben - ₽1500', 'Cat - ₽300']);

    fireEvent.click(screen.getByRole('button', { name: 'Cat - ₽300' }));

    expect(playerByName('Cat').rubles).toBe(250);
    expect(playerByName('Ann').rubles).toBe(150);
    expect(playerByName('Ann').tankRequisitionUsedThisLap).toBe(true);
    expect(screen.queryByText('🚛 TANK REQUISITION')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /REQUISITION ₽50/ })).not.toBeInTheDocument();
  });

  it('closes the requisition picker on cancel or a backdrop click, but not a click inside it', () => {
    update('Ann', { piece: 'tank' });
    render(<PlayerDashboard />);
    const openPicker = () => { fireEvent.click(screen.getByRole('button', { name: /REQUISITION ₽50/ })); };
    const heading = () => screen.queryByText('🚛 TANK REQUISITION');

    openPicker();
    fireEvent.click(screen.getByRole('button', { name: 'CANCEL' }));
    expect(heading()).not.toBeInTheDocument();

    openPicker();
    fireEvent.click(screen.getByText('Select a player to requisition ₽50 from:'));
    expect(heading()).toBeInTheDocument();

    const overlay = heading()?.closest('.modal-overlay');
    if (!(overlay instanceof HTMLElement)) throw new Error('overlay missing');
    fireEvent.click(overlay);
    expect(heading()).not.toBeInTheDocument();
    expect(playerByName('Ann').tankRequisitionUsedThisLap).toBe(false);
  });

  it.each([
    ['sickle', /HARVEST PROPERTY/, 'SICKLE HARVEST', { hasUsedSickleHarvest: true }],
    ['ironCurtain', /DISAPPEAR PROPERTY/, 'IRON CURTAIN: DISAPPEAR', { hasUsedIronCurtainDisappear: true }],
    ['statueOfLenin', /INSPIRING SPEECH/, "LENIN'S INSPIRING SPEECH", { hasUsedLeninSpeech: true }],
    ['tank', /REQUISITION ₽50/, '🚛 TANK REQUISITION', { tankRequisitionUsedThisLap: true }],
  ] as const)('lets the %s open its ability modal, and hides the button once used', (piece, button, title, used) => {
    update('Ann', { piece });
    const { unmount } = render(<PlayerDashboard />);

    fireEvent.click(screen.getByRole('button', { name: button }));
    expect(screen.getByText(title)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'CANCEL' }));
    expect(screen.queryByText(title)).not.toBeInTheDocument();
    unmount();

    update('Ann', used);
    render(<PlayerDashboard />);
    expect(screen.queryByRole('button', { name: button })).not.toBeInTheDocument();
  });

  it('offers no ability buttons to a piece without an active ability', () => {
    render(<PlayerDashboard />);

    for (const name of [/REQUISITION/, /HARVEST/, /DISAPPEAR/, /SPEECH/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });
});

describe('PlayerDashboard - turn controls', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('lets the player finish moving, which resolves their space', () => {
    setPhase('moving');
    render(<PlayerDashboard />);

    fireEvent.click(screen.getByRole('button', { name: 'FINISH MOVING' }));

    // Ann starts on STOY, so resolving her space offers the STOY pilfer
    const { turnPhase, pendingAction } = useGameStore.getState();
    expect(turnPhase).toBe('resolving');
    expect(pendingAction?.type).toBe('stoy-pilfer');
    expect(screen.queryByRole('button', { name: 'FINISH MOVING' })).not.toBeInTheDocument();
  });

  it('hides FINISH MOVING from an imprisoned player', () => {
    setPhase('moving');
    update('Ann', { inGulag: true });
    render(<PlayerDashboard />);

    expect(screen.queryByRole('button', { name: 'FINISH MOVING' })).not.toBeInTheDocument();
  });

  it('ends the turn and passes play to the next player', () => {
    setPhase('post-turn');
    render(<PlayerDashboard />);

    fireEvent.click(screen.getByRole('button', { name: 'END TURN' }));

    expect(useGameStore.getState().currentPlayerIndex).toBe(2);
    expect(within(cardFor('Ben')).getByText('CURRENT')).toBeInTheDocument();
  });

  it('offers END TURN as an escape hatch when the turn is stranded', () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    setPhase('resolving');
    render(<PlayerDashboard />);

    expect(screen.queryByRole('button', { name: 'END TURN' })).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(STRANDED_TURN_DELAY_MS); });

    expect(screen.getByRole('button', { name: 'END TURN' })).toBeInTheDocument();
    expect(warn).toHaveBeenCalled();
  });
});
