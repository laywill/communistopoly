// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import BoardCenter from '../../components/board/BoardCenter';
import { useGameStore } from '../../store/gameStore';
import type { PieceType, TurnPhase } from '../../types/game';

type StoreState = ReturnType<typeof useGameStore.getState>;

/** Ann (index 1) is the current player, holding the given piece. */
function setUpTurn(annPiece: PieceType | null, state: Partial<StoreState> = {}) {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: annPiece, isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
  ]);
  useGameStore.setState({
    gamePhase: 'playing',
    currentPlayerIndex: 1,
    pendingAction: null,
    isRolling: false,
    turnPhase: 'pre-roll',
    hasRolled: false,
    ...state,
  });
}

describe('BoardCenter - rolling and start-of-turn effects', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rolls the dice when a free player presses ROLL DICE', () => {
    const rollDice = vi.fn();
    setUpTurn('hammer', { rollDice });
    render(<BoardCenter />);

    fireEvent.click(screen.getByRole('button', { name: 'ROLL DICE' }));

    expect(rollDice).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().pendingAction).toBeNull();
  });

  it('makes the Sickle announce "For the Motherland!" instead of rolling straight away', () => {
    const rollDice = vi.fn();
    setUpTurn('sickle', { rollDice });
    render(<BoardCenter />);

    fireEvent.click(screen.getByRole('button', { name: 'ROLL DICE' }));

    expect(rollDice).not.toHaveBeenCalled();
    expect(useGameStore.getState().pendingAction).toEqual({
      type: 'sickle-motherland-announcement',
      data: { playerId: 'player-1' },
    });
  });

  it("starts a Gulag prisoner's turn automatically and offers no ROLL DICE button", () => {
    const handleGulagTurn = vi.fn();
    setUpTurn('hammer', { handleGulagTurn });
    useGameStore.getState().updatePlayer('player-1', { inGulag: true, gulagTurns: 1 });
    render(<BoardCenter />);

    expect(handleGulagTurn).toHaveBeenCalledWith('player-1');
    expect(screen.queryByRole('button', { name: 'ROLL DICE' })).not.toBeInTheDocument();
  });

  it('does not start a Gulag turn for a free player', () => {
    const handleGulagTurn = vi.fn();
    setUpTurn('hammer', { handleGulagTurn });
    render(<BoardCenter />);

    expect(handleGulagTurn).not.toHaveBeenCalled();
  });

  it('asks a starving Bread Loaf to beg before rolling', () => {
    setUpTurn('breadLoaf');
    useGameStore.getState().updatePlayer('player-1', { rubles: 99 });
    render(<BoardCenter />);

    expect(useGameStore.getState().pendingAction).toEqual({
      type: 'bread-loaf-begging',
      data: { playerId: 'player-1' },
    });
  });

  it('lets a Bread Loaf with ₽100 or more roll as normal', () => {
    setUpTurn('breadLoaf');
    useGameStore.getState().updatePlayer('player-1', { rubles: 100 });
    render(<BoardCenter />);

    expect(useGameStore.getState().pendingAction).toBeNull();
    expect(screen.getByText('🍞')).toBeInTheDocument();
  });

  it('does not make an imprisoned Bread Loaf beg', () => {
    const handleGulagTurn = vi.fn();
    setUpTurn('breadLoaf', { handleGulagTurn });
    useGameStore.getState().updatePlayer('player-1', { rubles: 10, inGulag: true });
    render(<BoardCenter />);

    expect(useGameStore.getState().pendingAction).toBeNull();
  });

  it('does not make a Bread Loaf beg once the turn is under way', () => {
    setUpTurn('breadLoaf', { turnPhase: 'moving', hasRolled: true });
    useGameStore.getState().updatePlayer('player-1', { rubles: 10 });
    render(<BoardCenter />);

    expect(useGameStore.getState().pendingAction).toBeNull();
  });
});

describe('BoardCenter - turn summary and card decks', () => {
  it('shows the deck sizes, current player, piece and phase', () => {
    setUpTurn('tank', { communistTestUsedQuestions: ['q1', 'q2'] });
    const deckSize = useGameStore.getState().partyDirectiveDeck.length;
    render(<BoardCenter />);

    expect(screen.getByText(`${String(deckSize)} cards`)).toBeInTheDocument();
    expect(screen.getByText('2 used')).toBeInTheDocument();
    expect(screen.getByText('Ann')).toBeInTheDocument();
    expect(screen.getByText('🚛')).toBeInTheDocument();
    expect(screen.getByText('Ready to Roll')).toBeInTheDocument();
  });

  it.each<[TurnPhase, string]>([
    ['rolling', 'Rolling Dice...'],
    ['moving', 'Moving...'],
    ['resolving', 'Resolving Space'],
    ['post-turn', 'Turn Complete'],
  ])('describes the %s phase', (phase, text) => {
    setUpTurn('hammer', { turnPhase: phase, hasRolled: true, pendingAction: { type: 'tax-payment' } });
    render(<BoardCenter />);

    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('shows a plain marker for a player without a piece', () => {
    setUpTurn(null);
    render(<BoardCenter />);

    expect(screen.getByText('●')).toBeInTheDocument();
  });

  it('shows an unrecognised phase (e.g. from an old save) by its raw name', () => {
    setUpTurn('hammer', { turnPhase: 'paused' as TurnPhase, hasRolled: true });
    render(<BoardCenter />);

    expect(screen.getByText('paused')).toBeInTheDocument();
  });
});
