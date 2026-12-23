// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import PropertySpace from '../../components/board/PropertySpace';
import RailwaySpace from '../../components/board/RailwaySpace';
import UtilitySpace from '../../components/board/UtilitySpace';
import CardSpace from '../../components/board/CardSpace';
import TaxSpace from '../../components/board/TaxSpace';
import CornerSpace from '../../components/board/CornerSpace';
import BoardSpaceComponent from '../../components/board/BoardSpace';
import PlayerPiece from '../../components/board/PlayerPiece';
import propertyStyles from '../../components/board/PropertySpace.module.css';
import cardStyles from '../../components/board/CardSpace.module.css';
import cornerStyles from '../../components/board/CornerSpace.module.css';
import { useGameStore } from '../../store/gameStore';
import { BOARD_SPACES } from '../../data/spaces';
import type { BoardSpace, PieceType, Property } from '../../types/game';
import { createTestPlayer } from '../helpers/gameStateHelpers';

function spaceById(id: number): BoardSpace {
  const space = BOARD_SPACES.find((s) => s.id === id);
  if (!space) throw new Error(`missing space ${String(id)}`);
  return space;
}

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

function patchProperty(spaceId: number, patch: Partial<Property>) {
  useGameStore.setState((state) => ({
    properties: state.properties.map((p) => (p.spaceId === spaceId ? { ...p, ...patch } : p)),
  }));
}

describe('PropertySpace', () => {
  beforeEach(setUpGame);

  it('shows the name, base quota and five empty collectivisation stars for a State property', () => {
    const { container } = render(<PropertySpace space={spaceById(1)} />);

    expect(screen.getByText('Camp Vorkuta')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getAllByText('☆')).toHaveLength(5);
    expect(screen.queryByText('★')).not.toBeInTheDocument();
    expect(screen.queryByTitle(/Owned by/)).not.toBeInTheDocument();
    const root = container.firstElementChild;
    expect(root).not.toHaveClass(propertyStyles.mortgaged);
    expect(root).not.toHaveClass(propertyStyles.completeGroup);
  });

  it("shows the custodian's colour, filled stars and mortgaged styling", () => {
    patchProperty(6, { custodianId: 'player-1', collectivizationLevel: 3, mortgaged: true });
    const { container } = render(<PropertySpace space={spaceById(6)} />);

    const indicator = screen.getByTitle('Owned by Ann');
    expect(indicator).toHaveStyle({ backgroundColor: '#1C3A5F' });
    expect(screen.getAllByText('★')).toHaveLength(3);
    expect(screen.getAllByText('☆')).toHaveLength(2);
    expect(container.firstElementChild).toHaveClass(propertyStyles.mortgaged);
    expect(container.firstElementChild).not.toHaveClass(propertyStyles.completeGroup);
  });

  it('highlights a property whose custodian holds the complete colour group', () => {
    patchProperty(1, { custodianId: 'player-2' });
    patchProperty(3, { custodianId: 'player-2' });
    const { container } = render(<PropertySpace space={spaceById(3)} />);

    expect(container.firstElementChild).toHaveClass(propertyStyles.completeGroup);
    expect(screen.getByTitle('Owned by Ben')).toHaveStyle({ backgroundColor: '#228B22' });
  });

  it('shows no ownership marker when the custodian is no longer among the players', () => {
    patchProperty(1, { custodianId: 'player-99' });
    render(<PropertySpace space={spaceById(1)} />);

    expect(screen.queryByTitle(/Owned by/)).not.toBeInTheDocument();
  });

  it('renders nothing for a space with no colour group', () => {
    const { container } = render(
      <PropertySpace space={{ id: 99, name: 'Nowhere', type: 'property' }} />
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('omits the quota when the space has none and no property record exists', () => {
    render(<PropertySpace space={{ id: 98, name: 'Unbuilt Plot', type: 'property', group: 'kremlin' }} />);

    expect(screen.getByText('Unbuilt Plot')).toBeInTheDocument();
    expect(screen.queryByText('₽')).not.toBeInTheDocument();
    expect(screen.getAllByText('☆')).toHaveLength(5);
  });
});

describe('RailwaySpace', () => {
  beforeEach(setUpGame);

  it('shows the station name and cost, with no controller marker for the State', () => {
    render(<RailwaySpace space={spaceById(5)} />);

    expect(screen.getByText('Moscow Station')).toBeInTheDocument();
    expect(screen.getByText('RAILWAY STATION')).toBeInTheDocument();
    expect(screen.getByText(`₽${String(spaceById(5).baseCost)}`)).toBeInTheDocument();
    expect(screen.queryByTitle(/Controlled by/)).not.toBeInTheDocument();
  });

  it("marks the station in its controller's colour", () => {
    patchProperty(5, { custodianId: 'player-1' });
    render(<RailwaySpace space={spaceById(5)} />);

    expect(screen.getByTitle('Controlled by Ann')).toHaveStyle({ backgroundColor: '#1C3A5F' });
  });

  it('shows no marker when the controller is no longer among the players', () => {
    patchProperty(5, { custodianId: 'player-99' });
    render(<RailwaySpace space={spaceById(5)} />);

    expect(screen.queryByTitle(/Controlled by/)).not.toBeInTheDocument();
  });
});

describe('UtilitySpace', () => {
  beforeEach(setUpGame);

  it('shows the lightning icon for the electricity board, unowned', () => {
    render(<UtilitySpace space={spaceById(12)} />);

    expect(screen.getByText('⚡')).toBeInTheDocument();
    expect(screen.getByText('State Electricity Board')).toBeInTheDocument();
    expect(screen.getByText(`₽${String(spaceById(12).baseCost)}`)).toBeInTheDocument();
    expect(screen.queryByTitle(/Controlled by/)).not.toBeInTheDocument();
  });

  it("shows the water icon and its controller's colour for the water collective", () => {
    patchProperty(28, { custodianId: 'player-2' });
    render(<UtilitySpace space={spaceById(28)} />);

    expect(screen.getByText('💧')).toBeInTheDocument();
    expect(screen.queryByText('⚡')).not.toBeInTheDocument();
    expect(screen.getByTitle('Controlled by Ben')).toHaveStyle({ backgroundColor: '#228B22' });
  });

  it('shows no marker when the controller is no longer among the players', () => {
    patchProperty(12, { custodianId: 'player-99' });
    render(<UtilitySpace space={spaceById(12)} />);

    expect(screen.queryByTitle(/Controlled by/)).not.toBeInTheDocument();
  });
});

describe('CardSpace', () => {
  it('shows a Party Directive space', () => {
    const { container } = render(<CardSpace space={spaceById(7)} />);

    expect(screen.getByText('☭')).toBeInTheDocument();
    expect(screen.getByText('Party Directive')).toBeInTheDocument();
    expect(screen.getByText('Draw Card')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass(cardStyles.partyDirective);
  });

  it('shows a Communist Test space', () => {
    const { container } = render(<CardSpace space={spaceById(2)} />);

    expect(screen.getByText('★')).toBeInTheDocument();
    expect(screen.getByText('Communist Test')).toBeInTheDocument();
    expect(screen.getByText('Answer Question')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass(cardStyles.communistTest);
  });
});

describe('TaxSpace', () => {
  it('describes the Revolutionary Contribution and its audit risk', () => {
    render(<TaxSpace space={spaceById(4)} />);

    expect(screen.getByText('Revolutionary Contribution')).toBeInTheDocument();
    expect(screen.getByText('15% of wealth')).toBeInTheDocument();
    expect(screen.getByText('Stalin may audit')).toBeInTheDocument();
    expect(screen.queryByText('Pay ₽100')).not.toBeInTheDocument();
  });

  it('describes the flat tax with the wealthiest surcharge', () => {
    const luxury = BOARD_SPACES.find((s) => s.type === 'tax' && s.id !== 4);
    if (!luxury) throw new Error('missing second tax space');
    render(<TaxSpace space={luxury} />);

    expect(screen.getByText('Pay ₽100')).toBeInTheDocument();
    expect(screen.getByText('₽200 if wealthiest')).toBeInTheDocument();
    expect(screen.queryByText('15% of wealth')).not.toBeInTheDocument();
  });
});

describe('CornerSpace', () => {
  it('shows STOY with its toll and pilfer hint', () => {
    const { container } = render(<CornerSpace space={spaceById(0)} />);

    expect(screen.getByText('STOY')).toBeInTheDocument();
    expect(screen.getByText('Pay ₽200')).toBeInTheDocument();
    expect(screen.getByText('Pilfer?')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass(cornerStyles.stoy);
  });

  it('shows the Gulag with its bars', () => {
    const { container } = render(<CornerSpace space={spaceById(10)} />);

    expect(screen.getByText('The Gulag')).toBeInTheDocument();
    expect(screen.getByText('||||')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass(cornerStyles.gulag);
  });

  it('shows the Breadline collecting from all', () => {
    const { container } = render(<CornerSpace space={spaceById(20)} />);

    expect(screen.getByText('Breadline')).toBeInTheDocument();
    expect(screen.getByText('Collect from all')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass(cornerStyles.breadline);
  });

  it('shows Enemy of the State sending players to the Gulag', () => {
    const { container } = render(<CornerSpace space={spaceById(30)} />);

    expect(screen.getByText('Enemy of the State')).toBeInTheDocument();
    expect(screen.getByText('TO GULAG')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass(cornerStyles.enemy);
  });

  it('renders an empty frame for an unrecognised corner', () => {
    const { container } = render(<CornerSpace space={{ id: 5, name: 'Odd Corner', type: 'corner' }} />);

    expect(container.firstElementChild).toHaveClass(cornerStyles.unknown);
    expect(screen.queryByText('Odd Corner')).not.toBeInTheDocument();
  });
});

describe('BoardSpace dispatcher', () => {
  beforeEach(setUpGame);

  it.each([
    [1, 'Camp Vorkuta'],
    [5, 'RAILWAY STATION'],
    [12, 'MEANS OF'],
    [7, 'Draw Card'],
    [4, 'Stalin may audit'],
  ])('renders space %i with its specialised component', (id, text) => {
    render(<BoardSpaceComponent space={spaceById(id)} />);

    expect(screen.getByText(text, { exact: false })).toBeInTheDocument();
  });

  it('falls back to a placeholder for a type it does not handle', () => {
    render(<BoardSpaceComponent space={spaceById(0)} />);

    expect(screen.getByText('Unknown space type')).toBeInTheDocument();
  });
});

describe('PlayerPiece', () => {
  it("shows the piece icon with the player's name and piece in the tooltip", () => {
    const { container } = render(
      <PlayerPiece player={createTestPlayer({ name: 'Ann', piece: 'hammer' })} />
    );

    expect(screen.getByTitle('Ann (The Hammer)')).toBeInTheDocument();
    expect(screen.getByText('🔨')).toBeInTheDocument();
    expect(container.firstElementChild).not.toHaveClass('current-player');
  });

  it('highlights the current player', () => {
    const { container } = render(
      <PlayerPiece player={createTestPlayer({ name: 'Ben', piece: 'tank' })} isCurrentPlayer />
    );

    expect(container.firstElementChild).toHaveClass('player-piece', 'current-player');
  });

  it('still renders a piece it does not recognise (e.g. from an old save), with a bare tooltip', () => {
    const legacyPiece = 'samovar' as PieceType;
    const { container } = render(
      <PlayerPiece player={createTestPlayer({ name: 'Cat', piece: legacyPiece })} />
    );

    expect(screen.getByTitle('Cat ()')).toBeInTheDocument();
    expect(container.querySelector('.piece-icon')).toBeEmptyDOMElement();
  });

  it('renders nothing for a player with no piece (Stalin)', () => {
    const { container } = render(
      <PlayerPiece player={createTestPlayer({ name: 'Stalin', piece: null, isStalin: true })} />
    );

    expect(container).toBeEmptyDOMElement();
  });
});
