// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import GameEndScreen from '../../components/screens/GameEndScreen';
import { useGameStore } from '../../store/gameStore';
import type { GameEndCondition, PieceType } from '../../types/game';

/** Stalin is player-0; Ann, Ben and Cat are player-1 to player-3. */
function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
    { name: 'Cat', piece: 'tank', isStalin: false },
  ]);
}

function endWith(condition: GameEndCondition, winnerId: string | null, durationMs?: number) {
  useGameStore.setState((state) => {
    const start = new Date(2026, 0, 1, 12, 0);
    return {
      gamePhase: 'ended',
      gameEndCondition: condition,
      winnerId,
      gameStatistics: {
        ...state.gameStatistics,
        gameStartTime: start,
        gameEndTime: durationMs === undefined ? undefined : new Date(start.getTime() + durationMs),
        totalTurns: 42,
        totalGulagSentences: 7,
        stateTreasuryPeak: 9876,
      },
    };
  });
}

function summaryValue(label: string): string | null | undefined {
  return screen.getByText(label).nextElementSibling?.textContent;
}

describe('GameEndScreen - survivor victory', () => {
  beforeEach(setUpGame);

  it("celebrates the survivor with their statistics and every comrade's fate", () => {
    const { updatePlayer } = useGameStore.getState();
    updatePlayer('player-1', { rank: 'innerCircle', rubles: 2500, properties: ['1', '3'] });
    updatePlayer('player-2', { isEliminated: true, eliminationReason: 'gulagTimeout', finalRank: 'partyMember', finalWealth: 12 });
    updatePlayer('player-3', { isEliminated: true, eliminationReason: 'redStarDemotion' });
    useGameStore.setState((state) => ({
      gameStatistics: {
        ...state.gameStatistics,
        playerStats: {
          ...state.gameStatistics.playerStats,
          'player-1': { ...state.gameStatistics.playerStats['player-1'], totalGulagTurns: 3, testsPassed: 5 },
        },
      },
    }));
    endWith('survivor', 'player-1', (2 * 60 + 15) * 60 * 1000);
    const { container } = render(<GameEndScreen />);

    expect(screen.getByRole('heading', { name: 'SURVIVOR' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'COMRADE ANN' })).toBeInTheDocument();
    expect(summaryValue('Final Rank:')).toBe('Inner Circle');
    expect(summaryValue('Final Wealth:')).toBe('₽2500');
    expect(summaryValue('Properties Controlled:')).toBe('2');
    expect(summaryValue('Time in Gulag:')).toBe('3 turns');
    expect(summaryValue('Tests Passed:')).toBe('5');
    expect(summaryValue('Turns Survived:')).toBe('42');
    expect(summaryValue('Game Duration:')).toBe('2h 15m');
    expect(summaryValue('Total Gulag Sentences:')).toBe('7');
    expect(summaryValue('Peak State Treasury:')).toBe('₽9876');

    const rows = Array.from(container.querySelectorAll('.player-row'));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveClass('survivor');
    expect(rows[0]).not.toHaveTextContent('(');
    // Eliminated comrades show the rank and wealth frozen at elimination, when recorded
    expect(rows[1]).toHaveClass('eliminated');
    expect(rows[1]).toHaveTextContent('Party Member');
    expect(rows[1]).toHaveTextContent('₽12');
    expect(rows[1]).toHaveTextContent('(gulag Timeout)');
    expect(rows[2]).toHaveTextContent('(red Star Demotion)');
    expect(rows[2]).toHaveTextContent('Proletariat');
  });

  it('shows no piece for a survivor without one and an unknown duration when the end time is missing', () => {
    useGameStore.getState().updatePlayer('player-1', { piece: null });
    endWith('survivor', 'player-1');
    const { container } = render(<GameEndScreen />);

    expect(container.querySelector('.winner-piece')).toBeEmptyDOMElement();
    expect(summaryValue('Game Duration:')).toBe('Unknown');
    expect(container.querySelector('.player-row .player-piece')).toHaveTextContent('●');
  });

  it('falls back to the standings when the named survivor cannot be found', () => {
    endWith('survivor', 'player-99');
    render(<GameEndScreen />);

    expect(screen.queryByRole('heading', { name: 'SURVIVOR' })).not.toBeInTheDocument();
    expect(screen.getByText('Final Standings')).toBeInTheDocument();
  });

  it('starts a new game from the end screen', () => {
    endWith('survivor', 'player-1', 0);
    render(<GameEndScreen />);

    fireEvent.click(screen.getByRole('button', { name: 'NEW GAME' }));

    expect(useGameStore.getState().gamePhase).toBe('setup');
    expect(useGameStore.getState().players).toEqual([]);
  });

  it('returns to the main menu from the end screen', () => {
    endWith('survivor', 'player-1', 0);
    render(<GameEndScreen />);

    fireEvent.click(screen.getByRole('button', { name: 'MAIN MENU' }));

    expect(useGameStore.getState().gamePhase).toBe('welcome');
  });
});

describe('GameEndScreen - the State wins', () => {
  beforeEach(setUpGame);

  it('mourns every fallen comrade, with cause and round', () => {
    const { updatePlayer } = useGameStore.getState();
    updatePlayer('player-1', { isEliminated: true, eliminationReason: 'bankruptcy', eliminationTurn: 4 });
    updatePlayer('player-2', { isEliminated: true, eliminationReason: 'execution', eliminationTurn: 9 });
    updatePlayer('player-3', { isEliminated: true, piece: 'samovar' as PieceType, eliminationTurn: 11 });
    endWith('stalinWins', null, 45 * 60 * 1000);
    const { container } = render(<GameEndScreen />);

    expect(screen.getByRole('heading', { name: 'THE STATE WINS' })).toBeInTheDocument();
    expect(screen.getByText('Long live Stalin.')).toBeInTheDocument();
    const rows = Array.from(container.querySelectorAll('.casualty-row'));
    expect(rows.map((r) => r.querySelector('.casualty-name')?.textContent)).toEqual(['Ann', 'Ben', 'Cat']);
    expect(rows[0]).toHaveTextContent('bankruptcy');
    expect(rows[0]).toHaveTextContent('Round 4');
    expect(rows[1]).toHaveTextContent('🌾');
    expect(rows[2].querySelector('.casualty-piece')).toHaveTextContent('●');
    expect(rows[2].querySelector('.casualty-cause')).toBeEmptyDOMElement();
    expect(summaryValue('Total Eliminated:')).toBe('3');
    expect(summaryValue('Game Duration:')).toBe('0h 45m');
    expect(screen.queryByText('Stalin')).not.toBeInTheDocument();
  });

  it('offers a new game and the main menu', () => {
    endWith('stalinWins', null);
    render(<GameEndScreen />);

    fireEvent.click(screen.getByRole('button', { name: 'MAIN MENU' }));
    expect(useGameStore.getState().gamePhase).toBe('welcome');
  });

  it('starts a new game after the State wins', () => {
    endWith('stalinWins', null);
    render(<GameEndScreen />);

    fireEvent.click(screen.getByRole('button', { name: 'NEW GAME' }));
    expect(useGameStore.getState().gamePhase).toBe('setup');
  });
});

describe('GameEndScreen - agreed ending', () => {
  beforeEach(setUpGame);

  it('announces the completed plan and lets the table leave', () => {
    endWith('unanimous', null, 60 * 60 * 1000);
    render(<GameEndScreen />);

    expect(screen.getByRole('heading', { name: 'THE FIVE-YEAR PLAN IS COMPLETE' })).toBeInTheDocument();
    expect(screen.getByText('The comrades have agreed to end the game.')).toBeInTheDocument();
    expect(summaryValue('Game Duration:')).toBe('1h 0m');

    fireEvent.click(screen.getByRole('button', { name: 'NEW GAME' }));
    expect(useGameStore.getState().gamePhase).toBe('setup');
  });

  it('awards no trophy when every comrade has been eliminated', () => {
    const { updatePlayer } = useGameStore.getState();
    updatePlayer('player-1', { isEliminated: true });
    updatePlayer('player-2', { isEliminated: true });
    updatePlayer('player-3', { isEliminated: true });
    endWith('unanimous', null);
    render(<GameEndScreen />);

    expect(screen.queryByText('🏆')).not.toBeInTheDocument();
    expect(screen.getByText('#1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'MAIN MENU' }));
    expect(useGameStore.getState().gamePhase).toBe('welcome');
  });
});
