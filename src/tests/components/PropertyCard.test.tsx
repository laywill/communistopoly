// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PropertyCard } from '../../components/property/PropertyCard';
import styles from '../../components/property/PropertyCard.module.css';
import { useGameStore } from '../../store/gameStore';
import { createTestProperty } from '../helpers/gameStateHelpers';

/** Stalin is player-0, Ann player-1, Ben player-2. */
function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false },
  ]);
}

describe('PropertyCard', () => {
  beforeEach(setUpGame);

  it('shows a State-held property with its group, base quota and special rule', () => {
    const { container } = render(<PropertyCard property={createTestProperty(3)} />);

    expect(screen.getByRole('heading', { name: 'Camp Kolyma' })).toBeInTheDocument();
    expect(screen.getByText('Siberian Work Camps')).toBeInTheDocument();
    expect(screen.getByText('STATE')).toBeInTheDocument();
    expect(screen.getByText('₽4')).toBeInTheDocument();
    expect(screen.getByText('⚠ Special Rule Applies')).toBeInTheDocument();
    expect(container.querySelector(`.${styles.colorBand}`)).toHaveStyle({ backgroundColor: '#8B6914' });
    expect(screen.queryByText('Current Quota:')).not.toBeInTheDocument();
    expect(screen.queryByText('MORTGAGED')).not.toBeInTheDocument();
    expect(container.querySelector(`.${styles.collectivization}`)).toBeNull();
    expect(container.firstElementChild).not.toHaveClass(styles.compact);
  });

  it('names the custodian and omits the special rule hint where none applies', () => {
    render(<PropertyCard property={createTestProperty(1, { custodianId: 'player-1' })} />);

    expect(screen.getByText('Ann')).toBeInTheDocument();
    expect(screen.queryByText('STATE')).not.toBeInTheDocument();
    expect(screen.queryByText('⚠ Special Rule Applies')).not.toBeInTheDocument();
  });

  it('falls back to STATE when the custodian is no longer among the players', () => {
    render(<PropertyCard property={createTestProperty(1, { custodianId: 'player-99' })} />);

    expect(screen.getByText('STATE')).toBeInTheDocument();
  });

  it('shows the current quota, collectivisation stars, level name and mortgage', () => {
    const property = createTestProperty(1, { custodianId: 'player-1', collectivizationLevel: 2, mortgaged: true });
    const { container } = render(<PropertyCard property={property} showCurrentQuota />);

    // Base quota ₽2 × Party Oversight multiplier 9
    expect(screen.getByText('Current Quota:')).toBeInTheDocument();
    expect(screen.getByText('₽18')).toBeInTheDocument();
    expect(screen.getByText('Party Oversight')).toBeInTheDocument();
    expect(container.querySelectorAll(`.${styles.collectivization} .${styles.star}`)).toHaveLength(2);
    expect(screen.getByText('MORTGAGED')).toBeInTheDocument();
  });

  it("crowns the fifth star for a People's Palace", () => {
    render(<PropertyCard property={createTestProperty(1, { collectivizationLevel: 5 })} />);

    expect(screen.getAllByText('☆')).toHaveLength(4);
    expect(screen.getAllByText('★')).toHaveLength(1);
    expect(screen.getByText("People's Palace")).toBeInTheDocument();
  });

  it('shows a compact card without group name, level name or special rule', () => {
    const { container } = render(
      <PropertyCard property={createTestProperty(3, { collectivizationLevel: 5 })} compact />
    );

    expect(container.firstElementChild).toHaveClass(styles.compact);
    expect(screen.queryByText('Siberian Work Camps')).not.toBeInTheDocument();
    expect(screen.queryByText("People's Palace")).not.toBeInTheDocument();
    expect(screen.queryByText('⚠ Special Rule Applies')).not.toBeInTheDocument();
    expect(container.querySelectorAll(`.${styles.compactStars} .${styles.star}`)).toHaveLength(5);
    expect(screen.getAllByText('★')).toHaveLength(1);
  });

  it('shows no stars on a compact card without collectivisation', () => {
    const { container } = render(<PropertyCard property={createTestProperty(1)} compact />);

    expect(container.querySelector(`.${styles.compactStars}`)).toBeNull();
  });

  it('omits quotas for a railway station, even when the current quota is requested', () => {
    render(<PropertyCard property={createTestProperty(5)} showCurrentQuota />);

    expect(screen.getByRole('heading', { name: 'Moscow Station' })).toBeInTheDocument();
    expect(screen.queryByText('Base Quota:')).not.toBeInTheDocument();
    expect(screen.queryByText('Current Quota:')).not.toBeInTheDocument();
  });

  it('draws no colour band for a space outside any group', () => {
    const { container } = render(<PropertyCard property={createTestProperty(4)} />);

    expect(screen.getByRole('heading', { name: 'Revolutionary Contribution' })).toBeInTheDocument();
    expect(container.querySelector(`.${styles.colorBand}`)).toBeNull();
  });

  it('renders nothing for a space that does not exist', () => {
    const { container } = render(<PropertyCard property={createTestProperty(99)} />);

    expect(container).toBeEmptyDOMElement();
  });
});
