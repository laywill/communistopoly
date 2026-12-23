// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import SetupScreen from '../../components/screens/SetupScreen';
import { useGameStore } from '../../store/gameStore';
import { PIECES } from '../../data/pieces';
import type { PieceType } from '../../types/game';

function nameInputs(): HTMLInputElement[] {
  return screen.getAllByPlaceholderText<HTMLInputElement>('Enter name...');
}

function pieceSelects(): HTMLSelectElement[] {
  return screen.getAllByRole<HTMLSelectElement>('combobox');
}

function typeName(index: number, name: string) {
  fireEvent.change(nameInputs()[index], { target: { value: name } });
}

/** Piece selects only exist for non-Stalin players, so select index 0 is player 1. */
function choosePiece(selectIndex: number, piece: PieceType) {
  fireEvent.change(pieceSelects()[selectIndex], { target: { value: piece } });
}

function optionValues(select: HTMLSelectElement): string[] {
  return Array.from(select.options).map((o) => o.value);
}

function beginButton(): HTMLElement {
  return screen.getByRole('button', { name: 'BEGIN THE REVOLUTION' });
}

function fillValidThreePlayerTable() {
  typeName(0, 'Joseph');
  typeName(1, 'Ann');
  typeName(2, 'Ben');
  choosePiece(0, 'hammer');
  choosePiece(1, 'tank');
}

describe('SetupScreen', () => {
  beforeEach(() => {
    useGameStore.getState().startNewGame();
  });

  it('starts with three comrades, the first serving as Stalin without a piece', () => {
    render(<SetupScreen />);

    expect(screen.getByRole('button', { name: '3' })).toHaveClass('count-btn', 'active');
    expect(nameInputs()).toHaveLength(3);
    expect(pieceSelects()).toHaveLength(2);
    expect(screen.getByText('COMRADE 1 (STALIN - Game Master)')).toBeInTheDocument();
    expect(screen.getByText('★ This player will control the game as Stalin')).toBeInTheDocument();
    expect(screen.getByText('COMRADE 2')).toBeInTheDocument();
    expect(screen.getByText('COMRADE 3')).toBeInTheDocument();
    expect(beginButton()).toBeDisabled();
  });

  it('offers every piece, with its icon and ability, to an unassigned comrade', () => {
    render(<SetupScreen />);

    const options = optionValues(pieceSelects()[0]);
    expect(options).toEqual(['', ...PIECES.map((p) => p.type)]);
    const hammer = PIECES[0];
    expect(within(pieceSelects()[0]).getByRole('option', { name: `${hammer.icon} ${hammer.name} - ${hammer.shortAbility}` }))
      .toBeInTheDocument();
  });

  it('adds and removes comrades as the player count changes, keeping names already entered', () => {
    render(<SetupScreen />);
    typeName(0, 'Joseph');
    typeName(1, 'Ann');
    choosePiece(0, 'hammer');

    fireEvent.click(screen.getByRole('button', { name: '5' }));
    expect(nameInputs()).toHaveLength(5);
    expect(screen.getByRole('button', { name: '5' })).toHaveClass('active');
    expect(screen.getByRole('button', { name: '3' })).not.toHaveClass('active');
    expect(nameInputs()[0]).toHaveValue('Joseph');
    expect(nameInputs()[1]).toHaveValue('Ann');
    expect(pieceSelects()[0]).toHaveValue('hammer');
    expect(nameInputs()[4]).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: '4' }));
    expect(nameInputs()).toHaveLength(4);
    expect(nameInputs()[1]).toHaveValue('Ann');
    expect(screen.getByText('COMRADE 4')).toBeInTheDocument();
    expect(screen.queryByText('COMRADE 5')).not.toBeInTheDocument();
  });

  it('removes a piece from the other comrades once someone has chosen it', () => {
    render(<SetupScreen />);

    choosePiece(0, 'hammer');

    expect(optionValues(pieceSelects()[1])).not.toContain('hammer');
    // The comrade holding the hammer can still see it
    expect(optionValues(pieceSelects()[0])).toContain('hammer');
  });

  it('enables the revolution only once every comrade is named and every non-Stalin comrade has a piece', () => {
    render(<SetupScreen />);

    typeName(0, 'Joseph');
    typeName(1, 'Ann');
    typeName(2, 'Ben');
    expect(beginButton()).toBeDisabled();

    choosePiece(0, 'hammer');
    expect(beginButton()).toBeDisabled();

    choosePiece(1, 'tank');
    expect(beginButton()).toBeEnabled();
  });

  it('treats a name of only spaces as missing', () => {
    render(<SetupScreen />);
    fillValidThreePlayerTable();

    typeName(2, '   ');

    expect(beginButton()).toBeDisabled();
  });

  it('starts the game with trimmed names and the chosen pieces', () => {
    render(<SetupScreen />);
    fillValidThreePlayerTable();
    typeName(1, '  Ann  ');

    fireEvent.click(beginButton());

    const state = useGameStore.getState();
    expect(state.gamePhase).toBe('playing');
    expect(state.players.map((p) => [p.name, p.piece, p.isStalin])).toEqual([
      ['Joseph', null, true],
      ['Ann', 'hammer', false],
      ['Ben', 'tank', false],
    ]);
  });

  it('caps names at twenty characters', () => {
    render(<SetupScreen />);

    expect(nameInputs()[0]).toHaveAttribute('maxLength', '20');
  });
});
