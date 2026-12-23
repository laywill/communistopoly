// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PieceAbilityIndicator } from '../../components/player/PieceAbilityIndicator';
import { createPlayerWithPiece } from '../helpers/pieceHelpers';
import { createTestPlayer } from '../helpers/gameStateHelpers';
import type { Player, PieceType } from '../../types/game';

function renderIndicator(player: Player): HTMLElement {
  const { container } = render(<PieceAbilityIndicator player={player} />);
  const root = container.firstElementChild;
  if (!(root instanceof HTMLElement)) throw new Error('indicator did not render');
  return root;
}

describe('PieceAbilityIndicator', () => {
  it('renders nothing for a player without a piece', () => {
    const { container } = render(<PieceAbilityIndicator player={createTestPlayer({ piece: null })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each<[PieceType, string, string]>([
    ['hammer', 'The Hammer', '🔨'],
    ['sickle', 'The Sickle', '🌙'],
    ['redStar', 'The Red Star', '⭐'],
    ['tank', 'The Tank', '🛡️'],
    ['breadLoaf', 'The Bread Loaf', '🍞'],
    ['ironCurtain', 'The Iron Curtain', '🚪'],
    ['vodkaBottle', 'The Vodka Bottle', '🍾'],
    ['statueOfLenin', 'The Statue of Lenin', '🗿'],
  ])('shows the name and emoji for the %s', (piece, name, emoji) => {
    renderIndicator(createPlayerWithPiece(piece));
    expect(screen.getByText(name)).toBeInTheDocument();
    expect(screen.getByText(emoji)).toBeInTheDocument();
  });

  describe('one-time ability availability styling', () => {
    it.each<[PieceType, Partial<Player>]>([
      ['sickle', { hasUsedSickleHarvest: true }],
      ['ironCurtain', { hasUsedIronCurtainDisappear: true }],
      ['statueOfLenin', { hasUsedLeninSpeech: true }],
      ['tank', { hasUsedTankGulagImmunity: true }],
    ])('marks the %s as available until used, then passive', (piece, usedState) => {
      const unused = renderIndicator(createPlayerWithPiece(piece));
      expect(unused).toHaveClass('piece-ability-indicator', 'ability-available');

      const used = renderIndicator(createPlayerWithPiece(piece, usedState));
      expect(used).toHaveClass('piece-ability-indicator', 'ability-passive');
      expect(used).not.toHaveClass('ability-available');
    });

    it.each<PieceType>(['hammer', 'redStar', 'breadLoaf', 'vodkaBottle'])(
      'always marks the %s as passive',
      (piece) => {
        expect(renderIndicator(createPlayerWithPiece(piece))).toHaveClass('ability-passive');
      }
    );
  });

  it('shows the status text for the ability', () => {
    renderIndicator(createPlayerWithPiece('sickle', { hasUsedSickleHarvest: true }));
    expect(screen.getByText('Harvest: Used | Passive: Half farm quotas')).toBeInTheDocument();
  });

  it('reminds the Sickle to shout before rolling', () => {
    renderIndicator(createPlayerWithPiece('sickle'));
    expect(screen.getByText(/Say "For the Motherland!" before rolling/)).toBeInTheDocument();
  });

  describe('Bread Loaf warnings', () => {
    it('warns a starving Bread Loaf below ₽100 that they must beg', () => {
      renderIndicator(createPlayerWithPiece('breadLoaf', { rubles: 99 }));
      expect(screen.getByText(/STARVING: Must beg this turn!/)).toBeInTheDocument();
      expect(screen.queryByText(/At wealth cap/)).not.toBeInTheDocument();
    });

    it('shows no warning between ₽100 and ₽999', () => {
      renderIndicator(createPlayerWithPiece('breadLoaf', { rubles: 100 }));
      expect(screen.queryByText(/STARVING/)).not.toBeInTheDocument();
      expect(screen.queryByText(/At wealth cap/)).not.toBeInTheDocument();
    });

    it('notes when the Bread Loaf is at the ₽1000 wealth cap', () => {
      renderIndicator(createPlayerWithPiece('breadLoaf', { rubles: 1000 }));
      expect(screen.getByText(/At wealth cap \(1000₽\)/)).toBeInTheDocument();
      expect(screen.queryByText(/STARVING/)).not.toBeInTheDocument();
    });

    it('does not warn other pieces about starving', () => {
      renderIndicator(createPlayerWithPiece('hammer', { rubles: 10 }));
      expect(screen.queryByText(/STARVING/)).not.toBeInTheDocument();
    });
  });

  describe('Red Star demotion warning', () => {
    it('warns a Party Member Red Star that demotion means execution', () => {
      renderIndicator(createPlayerWithPiece('redStar', { rank: 'partyMember' }));
      expect(screen.getByText(/WARNING: Demotion = Execution/)).toBeInTheDocument();
    });

    it('does not warn a Red Star at a higher rank', () => {
      renderIndicator(createPlayerWithPiece('redStar', { rank: 'commissar' }));
      expect(screen.queryByText(/Demotion = Execution/)).not.toBeInTheDocument();
    });
  });

  describe('Vodka Bottle drinking reminder', () => {
    it('stays quiet after four drinks', () => {
      renderIndicator(createPlayerWithPiece('vodkaBottle', { vodkaUseCount: 4 }));
      expect(screen.queryByText(/Very drunk!/)).not.toBeInTheDocument();
    });

    it('shows the drink count after more than four drinks', () => {
      renderIndicator(createPlayerWithPiece('vodkaBottle', { vodkaUseCount: 5 }));
      expect(screen.getByText(/Very drunk! \(5 drinks\)/)).toBeInTheDocument();
    });
  });

  it('reminds the Statue of Lenin to stand when Lenin is mentioned', () => {
    renderIndicator(createPlayerWithPiece('statueOfLenin'));
    expect(screen.getByText(/Stand when Lenin mentioned/)).toBeInTheDocument();
  });

  it('tells the Hammer to vote guilty in tribunals', () => {
    renderIndicator(createPlayerWithPiece('hammer'));
    expect(screen.getByText(/Must vote "guilty" in tribunals/)).toBeInTheDocument();
    expect(screen.queryByText(/Stand when Lenin mentioned/)).not.toBeInTheDocument();
  });
});
