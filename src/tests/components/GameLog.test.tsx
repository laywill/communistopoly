// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import GameLog from '../../components/game/GameLog';
import styles from '../../components/game/GameLog.module.css';
import { useGameStore } from '../../store/gameStore';
import type { LogEntry, LogEntryType } from '../../types/game';

function entry(id: string, type: LogEntryType, message: string, timestamp = new Date(2026, 0, 1, 14, 5)): LogEntry {
  return { id, type, message, timestamp };
}

describe('GameLog', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame();
  });

  it('invites the revolution to begin when nothing has been recorded', () => {
    render(<GameLog />);

    expect(screen.getByText('OFFICIAL PARTY RECORD')).toBeInTheDocument();
    expect(screen.getByText(/No events recorded yet/)).toBeInTheDocument();
  });

  it('lists entries newest first with their time', () => {
    useGameStore.setState({
      gameLog: [
        entry('a', 'system', 'First event', new Date(2026, 0, 1, 9, 7)),
        entry('b', 'movement', 'Second event', new Date(2026, 0, 1, 15, 30)),
      ],
    });
    const { container } = render(<GameLog />);

    const messages = Array.from(container.querySelectorAll(`.${styles.entryMessage}`)).map((el) => el.textContent);
    expect(messages).toEqual(['Second event', 'First event']);
    expect(screen.getByText('03:30 PM')).toBeInTheDocument();
    expect(screen.getByText('09:07 AM')).toBeInTheDocument();
    expect(screen.queryByText(/No events recorded yet/)).not.toBeInTheDocument();
  });

  it('accepts timestamps restored from a save as strings', () => {
    const restored = { ...entry('c', 'dice', 'Rolled 7'), timestamp: '2026-01-01T10:15:00' as unknown as Date };
    useGameStore.setState({ gameLog: [restored] });
    render(<GameLog />);

    expect(screen.getByText('10:15 AM')).toBeInTheDocument();
  });

  it.each<[LogEntryType, string]>([
    ['movement', styles.movement],
    ['payment', styles.payment],
    ['gulag', styles.gulag],
    ['rank', styles.rank],
    ['property', styles.property],
    ['tribunal', styles.tribunal],
    ['dice', styles.dice],
    ['system', styles.system],
  ])('colours a %s entry by its type', (type, className) => {
    useGameStore.setState({ gameLog: [entry('x', type, `A ${type} event`)] });
    render(<GameLog />);

    const row = screen.getByText(`A ${type} event`).parentElement;
    expect(row).toHaveClass(styles.entry, className);
  });

  it('treats an unknown entry type as a system message', () => {
    const legacy = entry('y', 'weather' as LogEntryType, 'It snowed');
    useGameStore.setState({ gameLog: [legacy] });
    render(<GameLog />);

    expect(screen.getByText('It snowed').parentElement).toHaveClass(styles.system);
  });
});
