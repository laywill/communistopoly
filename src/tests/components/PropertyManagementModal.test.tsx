// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PropertyManagementModal } from '../../components/modals/PropertyManagementModal';
import { useGameStore } from '../../store/gameStore';

const ANN = 'player-1';
const VORKUTA = 1; // base cost 60: mortgage ₽30, unmortgage ₽33
const KOLYMA = 3;
const MOSCOW_STATION = 5; // base cost 200
const MINISTRY_OF_LOVE = 19; // base cost 200: mortgage ₽100, unmortgage ₽110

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

function property(spaceId: number) {
  const prop = useGameStore.getState().properties.find((p) => p.spaceId === spaceId);
  if (!prop) throw new Error('property missing');
  return prop;
}

function annRubles(): number | undefined {
  return useGameStore.getState().players.find((p) => p.id === ANN)?.rubles;
}

function setMortgaged(spaceId: number) {
  useGameStore.setState((state) => ({
    properties: state.properties.map((p) => (p.spaceId === spaceId ? { ...p, mortgaged: true } : p)),
  }));
}

describe('PropertyManagementModal', () => {
  let confirmSpy: MockInstance<typeof window.confirm>;

  beforeEach(() => {
    setUp();
    confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    confirmSpy.mockRestore();
  });

  it('renders nothing for an unknown player', () => {
    const { container } = render(<PropertyManagementModal playerId="nobody" onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the player details and an empty-state message with no properties', () => {
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText('Ann')).toBeInTheDocument();
    expect(screen.getByText('Rank: proletariat')).toBeInTheDocument();
    expect(screen.getByText('₽500')).toBeInTheDocument();
    expect(screen.getByText('You do not have any properties under custodianship.')).toBeInTheDocument();
  });

  it('shows a partial group with its count and no complete marker', () => {
    give(VORKUTA);
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText('Siberian Work Camps')).toBeInTheDocument();
    expect(screen.getByText(/1 \/ 2/)).toBeInTheDocument();
    expect(screen.queryByText('✓ COMPLETE')).not.toBeInTheDocument();
    expect(screen.getByText('Base Quota:').nextElementSibling).toHaveTextContent('₽2');
    expect(screen.getByText('Level:').nextElementSibling).toHaveTextContent('None');
    expect(screen.queryByText('You do not have any properties under custodianship.')).not.toBeInTheDocument();
  });

  it('marks a complete group', () => {
    give(VORKUTA, KOLYMA);
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText(/2 \/ 2/)).toBeInTheDocument();
    expect(screen.getByText('✓ COMPLETE')).toBeInTheDocument();
  });

  it('shows railways with their value but no quota, level or mortgage button', () => {
    give(MOSCOW_STATION);
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText('Moscow Station')).toBeInTheDocument();
    expect(screen.getByText('Base Value:').nextElementSibling).toHaveTextContent('₽200');
    expect(screen.queryByText('Base Quota:')).not.toBeInTheDocument();
    expect(screen.queryByText(/MORTGAGE/)).not.toBeInTheDocument();
  });

  it('skips unknown spaces and properties missing from the store', () => {
    useGameStore.getState().updatePlayer(ANN, { properties: ['99', String(VORKUTA)] });
    useGameStore.setState((state) => ({
      properties: state.properties.filter((p) => p.spaceId !== VORKUTA),
    }));
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    expect(screen.getByText('Siberian Work Camps')).toBeInTheDocument();
    expect(screen.queryByText('Camp Vorkuta')).not.toBeInTheDocument();
  });

  it('mortgages a property after confirmation', () => {
    give(VORKUTA);
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    fireEvent.click(screen.getByText('MORTGAGE (₽30)'));

    expect(confirmSpy).toHaveBeenCalledWith('Mortgage Camp Vorkuta for ₽30?');
    expect(property(VORKUTA).mortgaged).toBe(true);
    expect(annRubles()).toBe(530);
    expect(screen.getByText('MORTGAGED')).toBeInTheDocument();
    expect(screen.getByText('UNMORTGAGE (₽33)')).toBeEnabled();
  });

  it('shows and charges 110% of the mortgage value to unmortgage, as in the rules example (#357)', () => {
    give(MINISTRY_OF_LOVE);
    setMortgaged(MINISTRY_OF_LOVE);
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    fireEvent.click(screen.getByText('UNMORTGAGE (₽110)'));

    expect(property(MINISTRY_OF_LOVE).mortgaged).toBe(false);
    expect(annRubles()).toBe(390);
  });

  it('leaves the property alone when the mortgage is not confirmed', () => {
    confirmSpy.mockReturnValue(false);
    give(VORKUTA);
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    fireEvent.click(screen.getByText('MORTGAGE (₽30)'));

    expect(property(VORKUTA).mortgaged).toBe(false);
    expect(annRubles()).toBe(500);
  });

  it('unmortgages a mortgaged property without asking', () => {
    give(VORKUTA);
    setMortgaged(VORKUTA);
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    fireEvent.click(screen.getByText('UNMORTGAGE (₽33)'));

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(property(VORKUTA).mortgaged).toBe(false);
    expect(annRubles()).toBe(467);
    expect(screen.queryByText('MORTGAGED')).not.toBeInTheDocument();
  });

  it('prevents mortgaging an improved property and shows its level', () => {
    give(VORKUTA, KOLYMA);
    useGameStore.getState().updateCollectivizationLevel(VORKUTA, 5);
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    const row = screen.getByText('Camp Vorkuta').closest('div')?.parentElement;
    const button = row?.querySelector('button');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', 'Cannot mortgage improved property');
    expect(row).toHaveTextContent("People's Palace☆☆☆☆★");
  });

  it('allows unmortgaging an improved property', () => {
    give(VORKUTA);
    useGameStore.getState().updateCollectivizationLevel(VORKUTA, 1);
    setMortgaged(VORKUTA);
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    const button = screen.getByText('UNMORTGAGE (₽33)');
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('title', '');
  });

  it('opens the improvements view and returns from it', () => {
    give(VORKUTA, KOLYMA);
    render(<PropertyManagementModal playerId={ANN} onClose={vi.fn()} />);

    fireEvent.click(screen.getByText('COLLECTIVIZE PROPERTIES'));
    expect(screen.getByText('PROPERTY COLLECTIVIZATION')).toBeInTheDocument();
    expect(screen.queryByText('PROPERTY MANAGEMENT')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('CLOSE'));
    expect(screen.getByText('PROPERTY MANAGEMENT')).toBeInTheDocument();
  });

  it('closes from the CLOSE button and the backdrop, but not from the modal body', () => {
    const onClose = vi.fn();
    const { container } = render(<PropertyManagementModal playerId={ANN} onClose={onClose} />);

    fireEvent.click(screen.getByText('PROPERTY MANAGEMENT'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('CLOSE'));
    fireEvent.click(container.firstChild as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
