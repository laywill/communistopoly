// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { BribeStalinModal } from '../../components/modals/BribeStalinModal'
import { useGameStore } from '../../store/gameStore'

function setupPrisoner (rubles: number): string {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false }
  ])
  const ann = useGameStore.getState().players.find((p) => p.name === 'Ann')
  if (!ann) throw new Error('player missing')
  useGameStore.getState().updatePlayer(ann.id, { inGulag: true, gulagTurns: 1, rubles })
  useGameStore.setState({
    gamePhase: 'playing',
    currentPlayerIndex: 1,
    turnPhase: 'pre-roll',
    pendingAction: { type: 'bribe-stalin', data: { playerId: ann.id, reason: 'gulag-escape' } }
  })
  return ann.id
}

describe('BribeStalinModal - further branches', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders nothing when the player does not exist', () => {
    setupPrisoner(1000)
    const { container } = render(<BribeStalinModal playerId="nobody" reason="gulag-escape" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the balance and the purpose of the bribe', () => {
    const id = setupPrisoner(1000)
    render(<BribeStalinModal playerId={id} reason="gulag-escape" />)

    expect(screen.getByText('₽1000')).toBeInTheDocument()
    expect(screen.getByText('Purpose:').parentElement).toHaveTextContent('Purpose: Release from the Gulag')
  })

  it.each<[string, string]>([
    ['property-favour', 'Favourable property pricing'],
    ['rank-promotion', 'Rank advancement'],
    ['tribunal-influence', 'Tribunal influence'],
    ['an unlisted favour', 'an unlisted favour']
  ])('describes the "%s" reason as "%s"', (reason, text) => {
    const id = setupPrisoner(1000)
    render(<BribeStalinModal playerId={id} reason={reason} />)

    expect(screen.getByText('Purpose:').parentElement).toHaveTextContent(`Purpose: ${text}`)
  })

  it('submits the amount chosen on the slider', () => {
    const id = setupPrisoner(1000)
    render(<BribeStalinModal playerId={id} reason="gulag-escape" />)

    fireEvent.change(screen.getByLabelText(/Bribe Amount/), { target: { value: '450' } })
    expect(screen.getByText('₽450')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Submit Bribe to Stalin' }))

    expect(screen.getByText('BRIBE SUBMITTED')).toBeInTheDocument()
    expect(screen.getByText('Your bribe of ₽450 has been submitted to Stalin')).toBeInTheDocument()
    const bribes = useGameStore.getState().pendingBribes
    expect(bribes).toHaveLength(1)
    expect(bribes[0]).toMatchObject({ playerId: id, amount: 450, reason: 'gulag-escape' })
  })

  it('will not let a prisoner with under ₽200 submit a bribe', () => {
    const id = setupPrisoner(150)
    render(<BribeStalinModal playerId={id} reason="gulag-escape" />)

    expect(screen.getByRole('button', { name: 'Submit Bribe to Stalin' })).toBeDisabled()
    expect(useGameStore.getState().pendingBribes).toHaveLength(0)
  })
})
