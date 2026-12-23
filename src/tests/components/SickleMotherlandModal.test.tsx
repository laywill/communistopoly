// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SickleMotherlandModal } from '../../components/modals/SickleMotherlandModal'
import { useGameStore } from '../../store/gameStore'

function setupSickle (rubles: number): string {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Sasha', piece: 'sickle', isStalin: false }
  ])
  const sasha = useGameStore.getState().players.find((p) => p.name === 'Sasha')
  if (!sasha) throw new Error('player missing')
  useGameStore.getState().updatePlayer(sasha.id, { rubles, sickleMotherlandForgotten: false })
  useGameStore.setState({ currentPlayerIndex: 1, turnPhase: 'pre-roll', hasRolled: false })
  return sasha.id
}

function getPlayer (id: string) {
  const player = useGameStore.getState().players.find((p) => p.id === id)
  if (!player) throw new Error('player missing')
  return player
}

function lastLogMessage (): string | undefined {
  const log = useGameStore.getState().gameLog
  return [...log].reverse().find((entry) => entry.type !== 'dice' && entry.message.includes('Sasha'))?.message
}

describe('SickleMotherlandModal', () => {
  beforeEach(() => {
    // 0.5 -> each die shows 4
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders nothing when the player does not exist', () => {
    setupSickle(100)
    const { container } = render(<SickleMotherlandModal playerId="nobody" onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the balance and no shortfall warning when the fine is affordable', () => {
    const id = setupSickle(100)
    render(<SickleMotherlandModal playerId={id} onClose={vi.fn()} />)

    expect(screen.getByText('Sasha')).toBeInTheDocument()
    expect(screen.getByText('₽100')).toBeInTheDocument()
    expect(screen.queryByText(/do not have ₽25/)).not.toBeInTheDocument()
  })

  it('announcing logs the cry, keeps the fine unpaid, closes and rolls the dice', () => {
    const id = setupSickle(100)
    const onClose = vi.fn()
    render(<SickleMotherlandModal playerId={id} onClose={onClose} />)

    fireEvent.click(screen.getByText('I REMEMBERED TO ANNOUNCE'))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(getPlayer(id).rubles).toBe(100)
    expect(getPlayer(id).sickleMotherlandForgotten).toBe(false)
    expect(lastLogMessage()).toContain('FOR THE MOTHERLAND!')
    const state = useGameStore.getState()
    expect(state.hasRolled).toBe(true)
    expect(state.turnPhase).toBe('rolling')
    expect(state.dice).toEqual([4, 4])
  })

  it('forgetting with enough money pays the ₽25 fine, records it and rolls', () => {
    const id = setupSickle(100)
    const onClose = vi.fn()
    render(<SickleMotherlandModal playerId={id} onClose={onClose} />)

    fireEvent.click(screen.getByText('I FORGOT'))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(getPlayer(id).rubles).toBe(75)
    expect(getPlayer(id).sickleMotherlandForgotten).toBe(true)
    expect(lastLogMessage()).toContain('paid ₽25 fine')
    expect(useGameStore.getState().hasRolled).toBe(true)
  })

  it('forgetting with exactly ₽25 still pays the fine', () => {
    const id = setupSickle(25)
    render(<SickleMotherlandModal playerId={id} onClose={vi.fn()} />)

    expect(screen.queryByText(/do not have ₽25/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('I FORGOT'))

    expect(getPlayer(id).rubles).toBe(0)
  })

  it('warns a player who cannot afford the fine, and records the lapse without charging', () => {
    const id = setupSickle(10)
    const onClose = vi.fn()
    render(<SickleMotherlandModal playerId={id} onClose={onClose} />)

    expect(screen.getByText(/do not have ₽25 to pay the fine/)).toBeInTheDocument()

    fireEvent.click(screen.getByText('I FORGOT'))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(getPlayer(id).rubles).toBe(10)
    expect(getPlayer(id).sickleMotherlandForgotten).toBe(true)
    expect(lastLogMessage()).toContain('cannot afford the ₽25 fine')
    expect(useGameStore.getState().hasRolled).toBe(true)
  })

  it('cannot be dismissed by clicking the backdrop or the modal body', () => {
    const id = setupSickle(100)
    const onClose = vi.fn()
    const { container } = render(<SickleMotherlandModal playerId={id} onClose={onClose} />)
    const overlay = container.firstChild as HTMLElement

    fireEvent.click(overlay)
    fireEvent.click(overlay.firstChild as HTMLElement)

    expect(onClose).not.toHaveBeenCalled()
    expect(useGameStore.getState().hasRolled).toBe(false)
  })
})
