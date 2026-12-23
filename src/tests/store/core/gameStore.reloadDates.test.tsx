// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import GameEndScreen from '../../../components/screens/GameEndScreen'
import { useGameStore } from '../../../store/gameStore'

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

describe('gameStore - every saved timestamp is a Date after a reload (#359)', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
  })

  it('revives the log, bribe, confession, denouncement, tribunal, purge and Five-Year Plan dates', async () => {
    setUpGameInPlay()
    const at = new Date(2026, 0, 1, 12, 0)
    const later = new Date(2026, 0, 1, 12, 30)
    useGameStore.setState({
      gameLog: [{ id: 'log-1', timestamp: at, type: 'system', message: 'Saved before the reload' }],
      pendingBribes: [{ id: 'bribe-1', playerId: 'player-1', amount: 50, reason: 'gulag', timestamp: at }],
      confessions: [{ id: 'conf-1', prisonerId: 'player-1', confession: 'I hoarded bread', timestamp: at, reviewed: false }],
      denouncementsThisRound: [{ id: 'den-1', accuserId: 'player-1', accusedId: 'player-2', crime: 'Hoarding', timestamp: at, roundNumber: 1 }],
      activeTribunal: {
        id: 'trib-1',
        accuserId: 'player-1',
        accusedId: 'player-2',
        crime: 'Hoarding',
        phase: 'accusation',
        phaseStartTime: at,
        witnessesFor: [],
        witnessesAgainst: [],
        requiredWitnesses: 0
      },
      activeGreatPurge: { isActive: true, votes: {}, timestamp: at },
      activeFiveYearPlan: { isActive: true, target: 500, collected: 0, deadline: later, startTime: at }
    })

    await reload()

    const state = useGameStore.getState()
    const dates: unknown[] = [
      state.gameLog.find((e) => e.id === 'log-1')?.timestamp,
      state.pendingBribes[0]?.timestamp,
      state.confessions[0]?.timestamp,
      state.denouncementsThisRound[0]?.timestamp,
      state.activeTribunal?.phaseStartTime,
      state.activeGreatPurge?.timestamp,
      state.activeFiveYearPlan?.startTime
    ]
    for (const date of dates) {
      expect(date).toBeInstanceOf(Date)
      expect((date as Date).getTime()).toBe(at.getTime())
    }
    expect(state.activeFiveYearPlan?.deadline).toBeInstanceOf(Date)
    expect(state.activeFiveYearPlan?.deadline.getTime()).toBe(later.getTime())
  })
})
