// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import Board from '../../components/board/Board';
import styles from '../../components/board/Board.module.css';
import { useGameStore } from '../../store/gameStore';

/** Stalin is player-0; Ann, Ben and Cat follow. Ann (index 1) is the current player. */
function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
    { name: 'Cat', piece: 'sickle', isStalin: false },
  ]);
  useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 1, pendingAction: null });
}

function moveTo(playerId: string, position: number) {
  useGameStore.getState().updatePlayer(playerId, { position });
}

function wrapperOf(element: HTMLElement): HTMLElement {
  const wrapper = element.closest<HTMLElement>(`.${styles.spaceWrapper}`);
  if (!wrapper) throw new Error('space wrapper not found');
  return wrapper;
}

describe('Board', () => {
  beforeEach(setUpGame);

  it('lays out all forty spaces around the centre', () => {
    const { container } = render(<Board />);

    expect(container.querySelectorAll(`.${styles.spaceWrapper}`)).toHaveLength(40);
    expect(container.querySelector(`.${styles.topRow}`)?.children).toHaveLength(11);
    expect(container.querySelector(`.${styles.bottomRow}`)?.children).toHaveLength(11);
    expect(container.querySelector(`.${styles.leftColumn}`)?.children).toHaveLength(9);
    expect(container.querySelector(`.${styles.rightColumn}`)?.children).toHaveLength(9);
    expect(screen.getByText('SOVIET CENTER')).toBeInTheDocument();
  });

  it('orders each edge so the board reads as a continuous loop', () => {
    const { container } = render(<Board />);

    const bottom = container.querySelector(`.${styles.bottomRow}`);
    expect(bottom?.firstElementChild).toHaveTextContent('The Gulag');
    expect(bottom?.lastElementChild).toHaveTextContent('STOY');

    const left = container.querySelector(`.${styles.leftColumn}`);
    expect(left?.firstElementChild).toHaveTextContent('Ministry of Love');
    expect(left?.lastElementChild).toHaveTextContent('Tractor Factory #47');
    expect(left?.firstElementChild).toHaveClass(styles.rotateLeft);

    const right = container.querySelector(`.${styles.rightColumn}`);
    expect(right?.firstElementChild).toHaveClass(styles.rotateRight);

    const top = container.querySelector(`.${styles.topRow}`);
    expect(top?.firstElementChild).toHaveTextContent('Breadline');
    expect(top?.lastElementChild).toHaveTextContent('Enemy of the State');
  });

  it('gathers every player at STOY at the start, highlighting the current player, and leaves Stalin off the board', () => {
    render(<Board />);

    const ann = screen.getByTitle('Ann (The Hammer)');
    const ben = screen.getByTitle('Ben (The Tank)');
    const cat = screen.getByTitle('Cat (The Sickle)');
    expect(ann).toHaveClass('current-player');
    expect(ben).not.toHaveClass('current-player');
    expect(cat).not.toHaveClass('current-player');
    expect(screen.queryByTitle(/^Stalin/)).not.toBeInTheDocument();

    const stoy = wrapperOf(ann);
    expect(stoy).toHaveTextContent('STOY');
    expect(stoy.querySelector(`.${styles.playersOnSpace}`)).toHaveClass(styles.playersBottom);
  });

  it("places pieces on ordinary spaces along each edge with that edge's alignment", () => {
    moveTo('player-1', 15); // left column
    moveTo('player-2', 25); // top row
    moveTo('player-3', 35); // right column
    render(<Board />);

    const annSpace = wrapperOf(screen.getByTitle('Ann (The Hammer)'));
    expect(annSpace).toHaveTextContent('Novosibirsk Station');
    expect(annSpace.querySelector(`.${styles.playersOnSpace}`)).toHaveClass(styles.playersLeft);

    const benSpace = wrapperOf(screen.getByTitle('Ben (The Tank)'));
    expect(benSpace).toHaveTextContent('Irkutsk Station');
    expect(benSpace.querySelector(`.${styles.playersOnSpace}`)).toHaveClass(styles.playersTop);

    const catSpace = wrapperOf(screen.getByTitle('Cat (The Sickle)'));
    expect(catSpace.querySelector(`.${styles.playersOnSpace}`)).toHaveClass(styles.playersRight);
  });

  it('shows a prisoner on the Gulag corner and leaves empty spaces without a piece tray', () => {
    moveTo('player-1', 10);
    moveTo('player-2', 3);
    moveTo('player-3', 3);
    const { container } = render(<Board />);

    const gulag = wrapperOf(screen.getByTitle('Ann (The Hammer)'));
    expect(gulag).toHaveTextContent('The Gulag');

    const kolyma = wrapperOf(screen.getByTitle('Ben (The Tank)'));
    expect(kolyma).toHaveTextContent('Camp Kolyma');
    expect(kolyma.querySelectorAll('.player-piece')).toHaveLength(2);

    // STOY is now empty, so it has no tray of pieces
    expect(container.querySelectorAll(`.${styles.playersOnSpace}`)).toHaveLength(2);
  });

  it('highlights no piece while the turn index rests on Stalin, who has no piece', () => {
    moveTo('player-1', 10);
    useGameStore.setState({ currentPlayerIndex: 0 });
    render(<Board />);

    expect(screen.getByTitle('Ann (The Hammer)')).not.toHaveClass('current-player');
    expect(screen.getByTitle('Ben (The Tank)')).not.toHaveClass('current-player');
  });
});
