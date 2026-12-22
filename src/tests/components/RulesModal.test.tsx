// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import RulesModal from '../../components/modals/RulesModal';

describe('RulesModal', () => {
  it('explains each part of the rules', () => {
    render(<RulesModal onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /HOW TO PLAY COMMUNISTOPOLY/ })).toBeInTheDocument();
    for (const section of ['OBJECTIVE', 'TURN STRUCTURE', 'PARTY RANKS', 'THE GULAG', 'DENOUNCEMENTS', 'WINNING (SURVIVING)']) {
      expect(screen.getByRole('heading', { name: section })).toBeInTheDocument();
    }
  });

  it('closes from the CLOSE button', () => {
    const onClose = vi.fn();
    render(<RulesModal onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'CLOSE' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes when the backdrop is clicked', () => {
    const onClose = vi.fn();
    const { container } = render(<RulesModal onClose={onClose} />);

    fireEvent.click(container.firstElementChild as HTMLElement);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open when the rules themselves are clicked', () => {
    const onClose = vi.fn();
    render(<RulesModal onClose={onClose} />);

    fireEvent.click(screen.getByRole('heading', { name: 'OBJECTIVE' }));

    expect(onClose).not.toHaveBeenCalled();
  });
});
