// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import GameEndScreen from '../../../components/screens/GameEndScreen'
import { useGameStore } from '../../../store/gameStore'
import { mergePersistedState, reviveGameStatistics } from '../../../store/helpers/persistence'
import type { GameStatistics } from '../../../types/game'

const SAVE_KEY = 'communistopoly-save'

function setUpGameInPlay () {
  useGameStore.getState().initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false }
  ])
  useGameStore.setState({ gamePhase: 'playing' })
}

/** Simulates a page load: in-memory state is reset and the save is read back. */
async function reload () {
  const saved = localStorage.getItem(SAVE_KEY)
  expect(saved).not.toBeNull()
  useGameStore.getState().resetGame()
  localStorage.setItem(SAVE_KEY, saved ?? '')
  await useGameStore.persist.rehydrate()
}

function stats (overrides: Record<string, unknown>): GameStatistics {
  return {
    ...useGameStore.getState().gameStatistics,
    ...overrides
  }
}

describe('gameStore - game statistics dates survive a reload (#356)', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
  })

  it('saves the dates as strings, which is why they need reviving', () => {
    setUpGameInPlay()
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as {
      state: { gameStatistics: { gameStartTime: unknown } }
    }
    expect(typeof saved.state.gameStatistics.gameStartTime).toBe('string')
  })

  it('restores gameStartTime as a Date, so checkGameEnd runs after a reload', async () => {
    setUpGameInPlay()
    const start = new Date(Date.now() - 60_000)
    useGameStore.setState((state) => ({
      gameStatistics: { ...state.gameStatistics, gameStartTime: start }
    }))

    await reload()

    const { gameStatistics, checkGameEnd } = useGameStore.getState()
    expect(gameStatistics.gameStartTime).toBeInstanceOf(Date)
    expect(gameStatistics.gameStartTime.getTime()).toBe(start.getTime())
    expect(checkGameEnd()).toBeNull()
  })

  it('still ends a timed-out game after a reload', async () => {
    setUpGameInPlay()
    useGameStore.setState((state) => ({
      gameStatistics: { ...state.gameStatistics, gameStartTime: new Date(Date.now() - 4 * 60 * 60 * 1000) }
    }))

    await reload()

    expect(useGameStore.getState().checkGameEnd()).toBe('timeout')
  })

  it('renders the end screen of a finished game after a reload', async () => {
    setUpGameInPlay()
    useGameStore.getState().endGame('unanimous', null)
    useGameStore.setState((state) => ({
      gameStatistics: {
        ...state.gameStatistics,
        gameStartTime: new Date(2026, 0, 1, 12, 0),
        gameEndTime: new Date(2026, 0, 1, 13, 25)
      }
    }))

    await reload()

    const { gameStatistics } = useGameStore.getState()
    expect(gameStatistics.gameEndTime).toBeInstanceOf(Date)
    render(<GameEndScreen />)
    expect(screen.getAllByText('1h 25m').length).toBeGreaterThan(0)
  })
})

describe('reviveGameStatistics', () => {
  it('turns ISO strings and epoch numbers back into Dates', () => {
    const revived = reviveGameStatistics(stats({
      gameStartTime: '2026-01-01T12:00:00.000Z',
      gameEndTime: Date.UTC(2026, 0, 1, 13)
    }))

    expect(revived.gameStartTime).toEqual(new Date('2026-01-01T12:00:00.000Z'))
    expect(revived.gameEndTime).toEqual(new Date('2026-01-01T13:00:00.000Z'))
  })

  it('keeps Dates that are already Dates', () => {
    const start = new Date(2026, 0, 1)
    expect(reviveGameStatistics(stats({ gameStartTime: start })).gameStartTime).toBe(start)
  })

  it('leaves an unfinished game without an end time', () => {
    const revived = reviveGameStatistics(stats({ gameStartTime: new Date(), gameEndTime: undefined }))
    expect('gameEndTime' in revived).toBe(false)
  })

  it('restarts the clock when the saved start time cannot be read', () => {
    const before = Date.now()
    for (const bad of ['not a date', null, {}, new Date(Number.NaN)]) {
      const revived = reviveGameStatistics(stats({ gameStartTime: bad, gameEndTime: 'garbage' }))
      expect(revived.gameStartTime.getTime()).toBeGreaterThanOrEqual(before)
      expect(revived.gameEndTime).toBeUndefined()
    }
  })

  it('keeps the other statistics', () => {
    const revived = reviveGameStatistics(stats({ gameStartTime: new Date(), totalTurns: 42 }))
    expect(revived.totalTurns).toBe(42)
  })
})

describe('mergePersistedState', () => {
  it('returns the current state when there is no save', () => {
    const current = useGameStore.getState()
    expect(mergePersistedState(undefined, current)).toEqual(current)
  })

  it('overlays a save without statistics unchanged', () => {
    const current = useGameStore.getState()
    expect(mergePersistedState({ roundNumber: 7 }, current).roundNumber).toBe(7)
  })
})
