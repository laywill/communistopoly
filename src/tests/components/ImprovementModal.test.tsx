// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ImprovementModal } from '../../components/modals/ImprovementModal';
import { useGameStore } from '../../store/gameStore';

const ANN = 'player-1';
const VORKUTA = 1;
const KOLYMA = 3;
const MOSCOW_STATION = 5;
const KOLKHOZ_SUNRISE = 6;

function setUp(rubles = 500) {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
  ]);
  store.updatePlayer(ANN, { rubles });
}

function give(...spaceIds: number[]) {
  const store = useGameStore.getState();
  store.updatePlayer(ANN, { properties: spaceIds.map(String) });
  spaceIds.forEach((id) => { store.setPropertyCustodian(id, ANN); });
}

function setLevel(spaceId: number, level: number) {
  useGameStore.getState().updateCollectivizationLevel(spaceId, level);
}

function levelOf(spaceId: number): number | undefined {
  return useGameStore.getState().properties.find((p) => p.spaceId === spaceId)?.collectivizationLevel;
}

/** The improve button inside the row for the named property. */
function rowButton(name: string): HTMLButtonElement {
  const row = screen.getByText(name).parentElement;
  const button = row?.querySelector('button');
  if (!(button instanceof HTMLButtonElement)) throw new Error(`no button for ${name}`);
  return button;
}

describe('ImprovementModal', () => {
  beforeEach(() => { setUp(); });

  it('renders nothing for an unknown player', () => {
    const { container } = render(<ImprovementModal playerId="nobody" onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the player, the level reference and an empty-state message with no properties', () => {
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText('Ann')).toBeInTheDocument();
    expect(screen.getByText('₽500')).toBeInTheDocument();
    expect(screen.getByText('You do not have any properties to improve.')).toBeInTheDocument();
    expect(screen.getByText("People's Palace")).toBeInTheDocument();
    expect(screen.getByText('+2900%')).toBeInTheDocument();
    expect(screen.getByText('★', { exact: false })).toBeInTheDocument();
  });

  it('ignores railways and unknown spaces, treating them as nothing to improve', () => {
    useGameStore.getState().updatePlayer(ANN, { properties: [String(MOSCOW_STATION), '99'] });
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.queryByText('Moscow Station')).not.toBeInTheDocument();
    expect(screen.queryByText('Trans-Siberian Railway Stations')).not.toBeInTheDocument();
    expect(screen.getByText('You do not have any properties to improve.')).toBeInTheDocument();
  });

  it('blocks improvement until the whole colour group is owned', () => {
    give(VORKUTA);
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText('Siberian Work Camps')).toBeInTheDocument();
    expect(screen.queryByText('COMPLETE SET')).not.toBeInTheDocument();
    const button = rowButton('Camp Vorkuta');
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Must own all properties in group');
    expect(screen.queryByText('You do not have any properties to improve.')).not.toBeInTheDocument();
  });

  it('blocks improvement across a group containing a mortgaged property', () => {
    give(VORKUTA, KOLYMA);
    useGameStore.setState((state) => ({
      properties: state.properties.map((p) => (p.spaceId === KOLYMA ? { ...p, mortgaged: true } : p)),
    }));
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    // The mortgaged property still completes the set, but neither property can be improved
    expect(screen.getByText('COMPLETE SET')).toBeInTheDocument();
    for (const name of ['Camp Vorkuta', 'Camp Kolyma']) {
      expect(rowButton(name)).toBeDisabled();
      expect(rowButton(name)).toHaveTextContent('Group has a mortgaged property');
    }

    fireEvent.click(rowButton('Camp Vorkuta'));
    expect(levelOf(VORKUTA)).toBe(0);
    expect(useGameStore.getState().players.find((p) => p.id === ANN)?.rubles).toBe(500);
  });

  it('allows improvement again once the group is unmortgaged', () => {
    give(VORKUTA, KOLYMA);
    useGameStore.setState((state) => ({
      properties: state.properties.map((p) => (p.spaceId === KOLYMA ? { ...p, mortgaged: true } : p)),
    }));
    useGameStore.getState().unmortgageProperty(KOLYMA, ANN);
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    expect(rowButton('Camp Vorkuta')).toBeEnabled();
    expect(rowButton('Camp Kolyma')).toBeEnabled();
  });

  it('pays the improvement cost into the State treasury', () => {
    give(VORKUTA, KOLYMA);
    const treasuryBefore = useGameStore.getState().stateTreasury;
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    fireEvent.click(rowButton('Camp Vorkuta'));

    expect(useGameStore.getState().stateTreasury).toBe(treasuryBefore + 100);
  });

  it('improves a property in a complete group, charging the player and logging it', () => {
    give(VORKUTA, KOLYMA);
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText('COMPLETE SET')).toBeInTheDocument();
    expect(screen.getAllByText("Worker's Committee (₽100)")).toHaveLength(2);
    const button = rowButton('Camp Vorkuta');
    expect(button).toBeEnabled();
    expect(button).toHaveTextContent('IMPROVE (₽100)');

    fireEvent.click(button);

    expect(levelOf(VORKUTA)).toBe(1);
    expect(useGameStore.getState().players.find((p) => p.id === ANN)?.rubles).toBe(400);
    expect(useGameStore.getState().gameLog.map((entry) => entry.message))
      .toContain("Ann improved Camp Vorkuta to Worker's Committee for ₽100");
    expect(screen.getByText('₽400')).toBeInTheDocument();
  });

  it('enforces even building across the group', () => {
    give(VORKUTA, KOLYMA);
    setLevel(VORKUTA, 1);
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    expect(rowButton('Camp Vorkuta')).toBeDisabled();
    expect(rowButton('Camp Vorkuta')).toHaveTextContent('Must improve evenly across group');
    expect(rowButton('Camp Kolyma')).toBeEnabled();
    expect(screen.getByText('Camp Vorkuta').parentElement).toHaveTextContent("Current:Worker's Committee☆");
  });

  it('blocks improvement the player cannot afford', () => {
    setUp(50);
    give(VORKUTA, KOLYMA);
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    expect(rowButton('Camp Vorkuta')).toBeDisabled();
    expect(rowButton('Camp Vorkuta')).toHaveTextContent('Insufficient rubles (need ₽100)');
  });

  it("charges the People's Palace price for the final level", () => {
    give(VORKUTA, KOLYMA);
    setLevel(VORKUTA, 4);
    setLevel(KOLYMA, 4);
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    expect(rowButton('Camp Vorkuta')).toHaveTextContent('IMPROVE (₽200)');
    fireEvent.click(rowButton('Camp Vorkuta'));

    expect(levelOf(VORKUTA)).toBe(5);
    expect(useGameStore.getState().players.find((p) => p.id === ANN)?.rubles).toBe(300);
  });

  it('shows the maximum level with no improve button', () => {
    give(VORKUTA, KOLYMA);
    setLevel(VORKUTA, 5);
    setLevel(KOLYMA, 5);
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.getAllByText('★ MAXIMUM LEVEL REACHED ★')).toHaveLength(2);
    expect(screen.queryByText(/IMPROVE \(/)).not.toBeInTheDocument();
    expect(screen.getAllByText("People's Palace").length).toBeGreaterThanOrEqual(3);
  });

  it('skips a property missing from the store without breaking its group', () => {
    give(VORKUTA, KOLYMA);
    useGameStore.setState((state) => ({
      properties: state.properties.filter((p) => p.spaceId !== KOLYMA),
    }));
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.queryByText('Camp Kolyma')).not.toBeInTheDocument();
    expect(rowButton('Camp Vorkuta')).toBeEnabled();
  });

  it('lists each owned colour group separately', () => {
    give(VORKUTA, KOLKHOZ_SUNRISE);
    render(<ImprovementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText('Siberian Work Camps')).toBeInTheDocument();
    expect(screen.getByText('Collective Farms')).toBeInTheDocument();
  });

  it('closes from the CLOSE button and the backdrop, but not from the modal body', () => {
    const onClose = vi.fn();
    const { container } = render(<ImprovementModal playerId={ANN} onClose={onClose} />);

    fireEvent.click(screen.getByText('PROPERTY COLLECTIVIZATION'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('CLOSE'));
    fireEvent.click(container.firstChild as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
