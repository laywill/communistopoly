// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { BeggingModal } from '../../components/modals/BeggingModal';
import { useGameStore } from '../../store/gameStore';
import type { Player } from '../../types/game';

interface Ids {
  bread: string;
  ann: string;
  ben: string;
  cat: string;
  dan: string;
}

function playerByName(name: string): Player {
  const player = useGameStore.getState().players.find((p) => p.name === name);
  if (!player) throw new Error(`player ${name} missing`);
  return player;
}

function rublesOf(id: string): number | undefined {
  return useGameStore.getState().players.find((p) => p.id === id)?.rubles;
}

function setup(): Ids {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Bread', piece: 'breadLoaf', isStalin: false },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
    { name: 'Cat', piece: 'tank', isStalin: false },
    { name: 'Dan', piece: 'redStar', isStalin: false },
  ]);
  const ids: Ids = {
    bread: playerByName('Bread').id,
    ann: playerByName('Ann').id,
    ben: playerByName('Ben').id,
    cat: playerByName('Cat').id,
    dan: playerByName('Dan').id,
  };
  const { updatePlayer } = useGameStore.getState();
  updatePlayer(ids.bread, { rubles: 40 });
  updatePlayer(ids.ann, { rubles: 500 });
  updatePlayer(ids.ben, { rubles: 30 });
  updatePlayer(ids.cat, { inGulag: true });
  updatePlayer(ids.dan, { isEliminated: true });
  return ids;
}

function chooseTarget(id: string) {
  fireEvent.change(screen.getByRole('combobox'), { target: { value: id } });
}

describe('BeggingModal', () => {
  let ids: Ids;

  beforeEach(() => {
    ids = setup();
  });

  it('renders nothing when the player does not exist', () => {
    const { container } = render(<BeggingModal playerId="nobody" onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('explains the starving player must beg and shows their balance', () => {
    render(<BeggingModal playerId={ids.bread} onClose={vi.fn()} />);

    expect(screen.getByText('Starving - Must Beg')).toBeInTheDocument();
    expect(screen.getByText('Bread')).toBeInTheDocument();
    expect(screen.getByText('₽40')).toBeInTheDocument();
  });

  it('only offers living players outside the Gulag, excluding the beggar', () => {
    render(<BeggingModal playerId={ids.bread} onClose={vi.fn()} />);

    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Select a player...', 'Stalin (₽1500)', 'Ann (₽500)', 'Ben (₽30)']);
  });

  it('highlights the selected request amount', () => {
    render(<BeggingModal playerId={ids.bread} onClose={vi.fn()} />);

    const amount50 = screen.getByRole('button', { name: '₽50' });
    const amount25 = screen.getByRole('button', { name: '₽25' });
    const amount100 = screen.getByRole('button', { name: '₽100' });
    expect(amount50.className).toMatch(/selected/);
    expect(amount25.className).not.toMatch(/selected/);

    fireEvent.click(amount25);
    expect(amount25.className).toMatch(/selected/);
    expect(amount50.className).not.toMatch(/selected/);

    fireEvent.click(amount100);
    expect(amount100.className).toMatch(/selected/);
    expect(amount25.className).not.toMatch(/selected/);

    fireEvent.click(amount50);
    expect(amount50.className).toMatch(/selected/);
    expect(amount100.className).not.toMatch(/selected/);
  });

  it('transfers the requested rubles when the comrade grants the plea', () => {
    const onClose = vi.fn();
    render(<BeggingModal playerId={ids.bread} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: '₽100' }));
    chooseTarget(ids.ann);

    expect(screen.getByText("Ann's Decision")).toBeInTheDocument();
    expect(screen.getByText(/is starving and begging for ₽100/)).toBeInTheDocument();
    expect(screen.getByText('Your Balance: ₽500')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /GRANT/ }));

    expect(rublesOf(ids.ann)).toBe(400);
    expect(rublesOf(ids.bread)).toBe(140);
    expect(useGameStore.getState().gameLog.some((e) => e.message.includes('Ann gave ₽100 to starving Bread'))).toBe(true);
    expect(screen.getByText('Begging Result')).toBeInTheDocument();
    expect(screen.getByText('You received ₽100 from your comrade!')).toBeInTheDocument();
    expect(screen.getByText('Current Balance: ₽140')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves balances untouched when the comrade refuses', () => {
    const onClose = vi.fn();
    render(<BeggingModal playerId={ids.bread} onClose={onClose} />);

    chooseTarget(ids.ann);
    fireEvent.click(screen.getByRole('button', { name: /REFUSE/ }));

    expect(rublesOf(ids.ann)).toBe(500);
    expect(rublesOf(ids.bread)).toBe(40);
    expect(useGameStore.getState().gameLog.some((e) => e.message === 'Ann refused to help starving Bread')).toBe(true);
    expect(screen.getByText('Your plea for help was refused...')).toBeInTheDocument();
    expect(screen.getByText('You remain starving (balance: ₽40)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('disables granting and warns when the comrade cannot afford the request', () => {
    render(<BeggingModal playerId={ids.bread} onClose={vi.fn()} />);

    chooseTarget(ids.ben);

    expect(screen.getByRole('button', { name: /GRANT/ })).toBeDisabled();
    expect(screen.getByText('You do not have ₽50 to give!')).toBeInTheDocument();
  });

  it('does nothing if the chosen comrade has vanished from the game', () => {
    render(<BeggingModal playerId={ids.bread} onClose={vi.fn()} />);

    chooseTarget(ids.ann);
    act(() => {
      useGameStore.setState({ players: useGameStore.getState().players.filter((p) => p.id !== ids.ann) });
    });

    expect(screen.getByRole('button', { name: /GRANT/ })).toBeDisabled();
    expect(screen.queryByText(/You do not have/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /REFUSE/ }));

    expect(screen.queryByText('Begging Result')).not.toBeInTheDocument();
  });

  it('stops clicks inside the modal from reaching elements behind it', () => {
    const outerClick = vi.fn();
    const { container } = render(
      <div onClick={outerClick}>
        <BeggingModal playerId={ids.bread} onClose={vi.fn()} />
      </div>
    );
    const overlay = container.firstElementChild?.firstElementChild;
    if (!(overlay instanceof HTMLElement)) throw new Error('overlay missing');

    fireEvent.click(overlay);
    fireEvent.click(screen.getByText('Starving - Must Beg'));
    chooseTarget(ids.ann);
    fireEvent.click(screen.getByText("Ann's Decision"));
    const decisionOverlay = container.firstElementChild?.firstElementChild;
    if (!(decisionOverlay instanceof HTMLElement)) throw new Error('overlay missing');
    fireEvent.click(decisionOverlay);
    fireEvent.click(screen.getByRole('button', { name: /REFUSE/ }));
    fireEvent.click(screen.getByText('Begging Result'));
    const resultOverlay = container.firstElementChild?.firstElementChild;
    if (!(resultOverlay instanceof HTMLElement)) throw new Error('overlay missing');
    fireEvent.click(resultOverlay);

    expect(outerClick).not.toHaveBeenCalled();
  });
});
