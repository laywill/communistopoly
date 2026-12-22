// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { GulagEscapeModal } from '../../components/modals/GulagEscapeModal'
import { useGameStore } from '../../store/gameStore'
import type { Player } from '../../types/game'

function setupPrisoner (overrides: Partial<Player> = {}): string {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false }
  ])
  const ann = useGameStore.getState().players.find((p) => p.name === 'Ann')
  if (!ann) throw new Error('player missing')
  useGameStore.getState().updatePlayer(ann.id, {
    inGulag: true,
    gulagTurns: 0,
    rubles: 1500,
    rank: 'partyMember',
    ...overrides
  })
  useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 1, turnPhase: 'pre-roll' })
  return ann.id
}

function getPlayer (id: string): Player {
  const player = useGameStore.getState().players.find((p) => p.id === id)
  if (!player) throw new Error('player missing')
  return player
}

describe('GulagEscapeModal - rendering branches', () => {
  it('renders nothing when the player does not exist', () => {
    setupPrisoner()
    const { container } = render(<GulagEscapeModal playerId="nobody" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing when the player is not in the Gulag', () => {
    const id = setupPrisoner({ inGulag: false })
    const { container } = render(<GulagEscapeModal playerId={id} />)
    expect(container).toBeEmptyDOMElement()
  })

  it.each<[number, string]>([
    [0, 'Double 6s'],
    [1, 'Double 5s or 6s'],
    [2, 'Double 4s, 5s, or 6s'],
    [3, 'Double 3s, 4s, 5s, or 6s'],
    [4, 'Any doubles']
  ])('on Gulag turn %i requires %s to escape', (turns, text) => {
    const id = setupPrisoner({ gulagTurns: turns })
    render(<GulagEscapeModal playerId={id} />)

    expect(screen.getByText(`Sentence: Day ${String(turns + 1)} of ???`)).toBeInTheDocument()
    expect(screen.getByText(`🎲 ROLL FOR ESCAPE (Need: ${text})`)).toBeInTheDocument()
  })

  it('names the prisoner and hides the card option when they hold no card', () => {
    const id = setupPrisoner()
    render(<GulagEscapeModal playerId={id} />)

    expect(screen.getByText('COMRADE ANN')).toBeInTheDocument()
    expect(screen.queryByText(/GET OUT OF GULAG FREE/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Insufficient funds/)).not.toBeInTheDocument()
  })

  it('disables paying and explains the shortfall when the prisoner has under ₽500', () => {
    const id = setupPrisoner({ rubles: 300 })
    render(<GulagEscapeModal playerId={id} />)

    expect(screen.getByText(/PAY ₽500/).closest('button')).toBeDisabled()
    expect(screen.getByText('Insufficient funds (Need ₽500, have ₽300)')).toBeInTheDocument()
  })
})

describe('GulagEscapeModal - escape options', () => {
  it('pays ₽500 for rehabilitation, releasing and demoting the prisoner', () => {
    const id = setupPrisoner()
    render(<GulagEscapeModal playerId={id} />)

    fireEvent.click(screen.getByText(/PAY ₽500/))

    const ann = getPlayer(id)
    expect(ann.inGulag).toBe(false)
    expect(ann.rubles).toBe(1000)
    expect(ann.rank).toBe('proletariat')
    expect(useGameStore.getState().turnPhase).toBe('post-turn')
  })

  it('uses the rehabilitation card for an immediate release', () => {
    const id = setupPrisoner({ hasFreeFromGulagCard: true })
    render(<GulagEscapeModal playerId={id} />)

    expect(screen.getByText('Immediate release with no penalties!')).toBeInTheDocument()
    fireEvent.click(screen.getByText(/GET OUT OF GULAG FREE/))

    const ann = getPlayer(id)
    expect(ann.inGulag).toBe(false)
    expect(ann.hasFreeFromGulagCard).toBe(false)
    expect(ann.rubles).toBe(1500)
  })

  it('opens the voucher request', () => {
    const id = setupPrisoner()
    render(<GulagEscapeModal playerId={id} />)

    fireEvent.click(screen.getByText(/REQUEST VOUCHER/))

    expect(useGameStore.getState().pendingAction).toEqual({ type: 'voucher-request', data: { prisonerId: id } })
  })

  it('opens the inform-on-comrade form', () => {
    const id = setupPrisoner()
    render(<GulagEscapeModal playerId={id} />)

    fireEvent.click(screen.getByText(/INFORM ON ANOTHER PLAYER/))

    expect(useGameStore.getState().pendingAction).toEqual({ type: 'inform-on-player', data: { informerId: id } })
  })

  it('opens the bribe form', () => {
    const id = setupPrisoner()
    render(<GulagEscapeModal playerId={id} />)

    fireEvent.click(screen.getByText(/BRIBE STALIN/))

    expect(useGameStore.getState().pendingAction).toEqual({
      type: 'bribe-stalin',
      data: { playerId: id, reason: 'gulag-escape' }
    })
  })
})

describe('GulagEscapeModal - rolling for escape', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // 0.99 -> each die shows 6
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('shows the dice while rolling, disables the card, then resolves the attempt', () => {
    const id = setupPrisoner({ hasFreeFromGulagCard: true })
    render(<GulagEscapeModal playerId={id} />)

    fireEvent.click(screen.getByText(/ROLL FOR ESCAPE/))

    expect(screen.getByText('🎲 ROLLING...')).toBeDisabled()
    expect(screen.getByText('Rolled: 6 and 6')).toBeInTheDocument()
    expect(screen.getByText(/GET OUT OF GULAG FREE/).closest('button')).toBeDisabled()
    expect(getPlayer(id).inGulag).toBe(true)

    act(() => { vi.advanceTimersByTime(1500) })

    expect(getPlayer(id).inGulag).toBe(false)
  })
})
