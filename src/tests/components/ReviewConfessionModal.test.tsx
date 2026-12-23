// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ReviewConfessionModal from '../../components/modals/ReviewConfessionModal';
import { useGameStore } from '../../store/gameStore';

const ANN = 'player-1';
const SUBMITTED = new Date(2026, 0, 15, 9, 30);

/** Puts Ann in the Gulag with a submitted confession, and returns the confession id. */
function setUpConfession(prisonerId = ANN): string {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'sickle', isStalin: false },
  ]);
  useGameStore.setState({ gamePhase: 'playing' });
  useGameStore.getState().updatePlayer(ANN, { inGulag: true, gulagTurns: 4, rank: 'partyMember' });
  useGameStore.setState({
    confessions: [
      { id: 'confession-1', prisonerId, confession: 'I hoarded bread', timestamp: SUBMITTED, reviewed: false },
    ],
    pendingAction: { type: 'review-confession', data: { confessionId: 'confession-1' } },
  });
  return 'confession-1';
}

function ann() {
  const found = useGameStore.getState().players.find((p) => p.id === ANN);
  if (!found) throw new Error('Ann missing');
  return found;
}

describe('ReviewConfessionModal', () => {
  beforeEach(() => {
    setUpConfession();
  });

  it('renders nothing when the confession does not exist', () => {
    const { container } = render(<ReviewConfessionModal confessionId="missing" />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when the prisoner has left the game', () => {
    const id = setUpConfession('ghost');
    const { container } = render(<ReviewConfessionModal confessionId={id} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows the prisoner, their confession and when it was submitted', () => {
    render(<ReviewConfessionModal confessionId="confession-1" />);

    expect(screen.getByRole('heading', { name: 'Ann' })).toBeInTheDocument();
    expect(screen.getByText('sickle')).toBeInTheDocument();
    expect(screen.getByText('Gulag Turn: 4/10')).toBeInTheDocument();
    expect(screen.getByText('Rank: partyMember')).toBeInTheDocument();
    expect(screen.getByText('"I hoarded bread"')).toBeInTheDocument();
    expect(screen.getByText(`Submitted: ${SUBMITTED.toLocaleString()}`)).toBeInTheDocument();
  });

  it('accepting releases the prisoner and clears the pending review', () => {
    render(<ReviewConfessionModal confessionId="confession-1" />);

    fireEvent.click(screen.getByRole('button', { name: '✓ ACCEPT - RELEASE FROM GULAG' }));

    expect(ann().inGulag).toBe(false);
    expect(ann().gulagTurns).toBe(0);
    expect(useGameStore.getState().confessions[0]).toMatchObject({ reviewed: true, accepted: true });
    expect(useGameStore.getState().pendingAction).toBeNull();
  });

  it('rejecting keeps the prisoner in the Gulag and clears the pending review', () => {
    render(<ReviewConfessionModal confessionId="confession-1" />);

    fireEvent.click(screen.getByRole('button', { name: '✗ REJECT - REMAIN IN GULAG' }));

    expect(ann().inGulag).toBe(true);
    expect(ann().gulagTurns).toBe(4);
    expect(useGameStore.getState().confessions[0]).toMatchObject({ reviewed: true, accepted: false });
    expect(useGameStore.getState().pendingAction).toBeNull();
  });
});
