// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PartyDirectiveModal } from '../../components/modals/PartyDirectiveModal'
import { useGameStore } from '../../store/gameStore'
import type { DirectiveCard, DirectiveEffect } from '../../data/partyDirectiveCards'
import { createTestProperty } from '../helpers/gameStateHelpers'

function makeCard (effect: DirectiveEffect, extra: Partial<DirectiveCard> = {}): DirectiveCard {
  return {
    id: 'pd-test',
    title: 'TEST DIRECTIVE',
    description: 'A directive from the Party for testing.',
    effect,
    ...extra
  }
}

function setupGame (): string {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false }
  ])
  useGameStore.getState().initializeProperties()
  const ann = useGameStore.getState().players.find((p) => p.name === 'Ann')
  if (!ann) throw new Error('player missing')
  return ann.id
}

function getPlayer (id: string) {
  const player = useGameStore.getState().players.find((p) => p.id === id)
  if (!player) throw new Error('player missing')
  return player
}

function effectText (): HTMLElement | null {
  return screen.getByText('Effect:').nextElementSibling as HTMLElement | null
}

function renderRevealed (card: DirectiveCard, playerId: string, onClose = vi.fn()) {
  const utils = render(<PartyDirectiveModal card={card} playerId={playerId} onClose={onClose} />)
  fireEvent.click(screen.getByText('REVEAL DIRECTIVE'))
  return { ...utils, onClose }
}

describe('PartyDirectiveModal', () => {
  let annId: string

  beforeEach(() => {
    annId = setupGame()
  })

  it('renders nothing when the player does not exist', () => {
    const { container } = render(
      <PartyDirectiveModal card={makeCard({ type: 'gulag' })} playerId="nobody" onClose={vi.fn()} />
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the card back with the drawing player before reveal, hiding the card details', () => {
    render(<PartyDirectiveModal card={makeCard({ type: 'gulag' })} playerId={annId} onClose={vi.fn()} />)

    expect(screen.getByText('The Party Provides')).toBeInTheDocument()
    expect(screen.getByText('Ann')).toBeInTheDocument()
    expect(screen.queryByText('TEST DIRECTIVE')).not.toBeInTheDocument()
    expect(screen.queryByText('APPLY DIRECTIVE')).not.toBeInTheDocument()
  })

  it('reveals the title, description and flavour text', () => {
    renderRevealed(makeCard({ type: 'gulag' }, { flavourText: 'The Party is always right.' }), annId)

    expect(screen.getByText('TEST DIRECTIVE')).toBeInTheDocument()
    expect(screen.getByText('A directive from the Party for testing.')).toBeInTheDocument()
    expect(screen.getByText('The Party is always right.')).toBeInTheDocument()
  })

  it('omits the flavour text block when the card has none', () => {
    const { container } = renderRevealed(makeCard({ type: 'gulag' }), annId)
    expect(container.querySelector('em')).toBeNull()
  })

  it.each<[string, DirectiveEffect, string]>([
    ['move with destination', { type: 'move', destination: 5 }, 'Move to position 5'],
    ['move without destination', { type: 'move' }, 'Move to position unknown'],
    ['move forward', { type: 'moveRelative', spaces: 3 }, 'Move forward 3 spaces'],
    ['move backward', { type: 'moveRelative', spaces: -3 }, 'Move backward 3 spaces'],
    ['move with no spaces', { type: 'moveRelative' }, 'Move backward 0 spaces'],
    ['collect money', { type: 'money', amount: 50 }, 'Collect ₽50'],
    ['pay money', { type: 'money', amount: -75 }, 'Pay ₽75'],
    ['money with no amount', { type: 'money' }, 'Pay ₽0'],
    ['gulag', { type: 'gulag' }, 'Go directly to Gulag'],
    ['free from gulag', { type: 'freeFromGulag' }, 'Keep this card - use to escape Gulag'],
    ['rank up', { type: 'rankChange', direction: 'up' }, 'Advance one rank'],
    ['rank down', { type: 'rankChange', direction: 'down' }, 'Lose one rank'],
    ['collect from all', { type: 'collectFromAll', amount: 10 }, 'Collect ₽10 from each player'],
    ['collect from all with no amount', { type: 'collectFromAll' }, 'Collect ₽0 from each player'],
    ['pay to all', { type: 'payToAll', amount: 20 }, 'Pay ₽20 to each player'],
    ['pay to all with no amount', { type: 'payToAll' }, 'Pay ₽0 to each player'],
    ['custom', { type: 'custom', handler: 'triggerAnonymousTribunal' }, 'A directive from the Party for testing.']
  ])('describes the %s effect', (_label, effect, expected) => {
    renderRevealed(makeCard(effect), annId)

    expect(effectText()).toHaveTextContent(expected)
  })

  it('falls back to the card description for an unrecognised effect type', () => {
    // Saved games could carry an effect type this build does not know about
    const unknownEffect = JSON.parse('{"type":"mystery"}') as DirectiveEffect
    renderRevealed(makeCard(unknownEffect), annId)
    expect(effectText())
      .toHaveTextContent('A directive from the Party for testing.')
  })

  it('shows the keep-card notice only for a free-from-Gulag card', () => {
    renderRevealed(makeCard({ type: 'freeFromGulag' }), annId)
    expect(screen.getByText(/saved to your inventory/)).toBeInTheDocument()
  })

  it('does not show the keep-card notice for other cards', () => {
    renderRevealed(makeCard({ type: 'gulag' }), annId)
    expect(screen.queryByText(/saved to your inventory/)).not.toBeInTheDocument()
    expect(screen.queryByText('Tax Breakdown:')).not.toBeInTheDocument()
  })

  describe('property tax', () => {
    beforeEach(() => {
      const benId = useGameStore.getState().players.find((p) => p.name === 'Ben')?.id ?? ''
      useGameStore.setState({
        properties: [
          createTestProperty(1, { custodianId: annId, collectivizationLevel: 2 }),
          createTestProperty(3, { custodianId: annId, collectivizationLevel: 1 }),
          createTestProperty(6, { custodianId: benId, collectivizationLevel: 4 }),
          createTestProperty(8)
        ]
      })
    })

    it('totals per-property and per-improvement charges for the player only', () => {
      renderRevealed(
        makeCard({ type: 'propertyTax', perProperty: 25, perImprovement: 10 }),
        annId
      )

      expect(effectText())
        .toHaveTextContent('Pay ₽80 in taxes (2 properties, 3 improvements)')
      const items = screen.getAllByRole('listitem')
      expect(items).toHaveLength(2)
      expect(items[0]).toHaveTextContent('2 properties × ₽25 = ₽50')
      expect(items[1]).toHaveTextContent('3 improvements × ₽10 = ₽30')
    })

    it('shows only the per-property line when there is no improvement charge', () => {
      renderRevealed(makeCard({ type: 'propertyTax', perProperty: 40 }), annId)

      expect(effectText())
        .toHaveTextContent('Pay ₽80 in taxes (2 properties, 3 improvements)')
      const items = screen.getAllByRole('listitem')
      expect(items).toHaveLength(1)
      expect(items[0]).toHaveTextContent('2 properties × ₽40 = ₽80')
    })

    it('shows only the per-improvement line when there is no property charge', () => {
      renderRevealed(
        makeCard({ type: 'propertyTax', perProperty: 0, perImprovement: 15 }),
        annId
      )

      expect(effectText())
        .toHaveTextContent('Pay ₽45 in taxes (2 properties, 3 improvements)')
      const items = screen.getAllByRole('listitem')
      expect(items).toHaveLength(1)
      expect(items[0]).toHaveTextContent('3 improvements × ₽15 = ₽45')
    })

    it('shows an empty breakdown when neither charge is set', () => {
      renderRevealed(makeCard({ type: 'propertyTax', perImprovement: 0 }), annId)

      expect(screen.getByText('Tax Breakdown:')).toBeInTheDocument()
      expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    })
  })

  it('applies the directive to the store and then lets the player continue', () => {
    const onClose = vi.fn()
    renderRevealed(makeCard({ type: 'money', amount: 200 }), annId, onClose)
    const before = getPlayer(annId).rubles

    fireEvent.click(screen.getByText('APPLY DIRECTIVE'))

    expect(getPlayer(annId).rubles).toBe(before + 200)
    expect(screen.queryByText('APPLY DIRECTIVE')).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText('CONTINUE'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('awards the free-from-Gulag card when applied', () => {
    renderRevealed(makeCard({ type: 'freeFromGulag' }), annId)
    fireEvent.click(screen.getByText('APPLY DIRECTIVE'))
    expect(getPlayer(annId).hasFreeFromGulagCard).toBe(true)
  })

  it('does not close when the backdrop or card is clicked, before or after reveal', () => {
    const onClose = vi.fn()
    const { container } = render(
      <PartyDirectiveModal card={makeCard({ type: 'gulag' })} playerId={annId} onClose={onClose} />
    )
    const overlay = container.firstChild as HTMLElement
    fireEvent.click(overlay)
    fireEvent.click(overlay.firstChild as HTMLElement)

    fireEvent.click(screen.getByText('REVEAL DIRECTIVE'))
    const revealedOverlay = container.firstChild as HTMLElement
    fireEvent.click(revealedOverlay)
    fireEvent.click(revealedOverlay.firstChild as HTMLElement)

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByText('APPLY DIRECTIVE')).toBeInTheDocument()
  })
})
