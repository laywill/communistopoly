// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import Dice from '../../components/game/Dice';
import styles from '../../components/game/Dice.module.css';

describe('Dice', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the faces and total of a settled roll', () => {
    const { container } = render(<Dice die1={2} die2={5} isRolling={false} isDoubles={false} />);

    expect(screen.getByText('⚁')).toBeInTheDocument();
    expect(screen.getByText('⚄')).toBeInTheDocument();
    expect(screen.getByText('Total: 7')).toBeInTheDocument();
    expect(screen.queryByText('DOUBLES!')).not.toBeInTheDocument();
    expect(container.querySelector(`.${styles.diceWrapper}`)).not.toHaveClass(styles.doubles);
    expect(container.querySelector(`.${styles.rolling}`)).toBeNull();
  });

  it('celebrates settled doubles', () => {
    const { container } = render(<Dice die1={4} die2={4} isRolling={false} isDoubles />);

    expect(screen.getAllByText('⚃')).toHaveLength(2);
    expect(screen.getByText('DOUBLES!')).toBeInTheDocument();
    expect(container.querySelector(`.${styles.diceWrapper}`)).toHaveClass(styles.doubles);
  });

  it('tumbles through random faces while rolling, then settles and reports completion', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // always a six
    const onRollComplete = vi.fn();
    const { container } = render(
      <Dice die1={3} die2={3} isRolling isDoubles onRollComplete={onRollComplete} />
    );

    expect(container.querySelectorAll(`.${styles.rolling}`)).toHaveLength(2);
    // Doubles are not announced until the dice stop
    expect(screen.queryByText('DOUBLES!')).not.toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(100); });
    expect(screen.getAllByText('⚅')).toHaveLength(2);
    expect(screen.getByText('Total: 12')).toBeInTheDocument();
    expect(onRollComplete).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(1400); });
    expect(screen.getAllByText('⚂')).toHaveLength(2);
    expect(screen.getByText('Total: 6')).toBeInTheDocument();
    expect(onRollComplete).toHaveBeenCalledTimes(1);
  });

  it('settles without error when no completion callback is supplied', () => {
    render(<Dice die1={1} die2={6} isRolling isDoubles={false} />);

    act(() => { vi.advanceTimersByTime(1500); });

    expect(screen.getByText('Total: 7')).toBeInTheDocument();
  });

  it('stops the animation when unmounted mid-roll', () => {
    const onRollComplete = vi.fn();
    const { unmount } = render(
      <Dice die1={2} die2={3} isRolling isDoubles={false} onRollComplete={onRollComplete} />
    );

    unmount();
    act(() => { vi.advanceTimersByTime(2000); });

    expect(onRollComplete).not.toHaveBeenCalled();
  });

  it('jumps straight to new values when the roll finishes early', () => {
    const onRollComplete = vi.fn();
    const { rerender } = render(
      <Dice die1={2} die2={3} isRolling isDoubles={false} onRollComplete={onRollComplete} />
    );

    rerender(<Dice die1={5} die2={6} isRolling={false} isDoubles={false} onRollComplete={onRollComplete} />);
    act(() => { vi.advanceTimersByTime(2000); });

    expect(screen.getByText('Total: 11')).toBeInTheDocument();
    expect(onRollComplete).not.toHaveBeenCalled();
  });

  it('falls back to a blank-one face for an out-of-range value', () => {
    render(<Dice die1={0} die2={7} isRolling={false} isDoubles={false} />);

    expect(screen.getAllByText('⚀')).toHaveLength(2);
  });
});
