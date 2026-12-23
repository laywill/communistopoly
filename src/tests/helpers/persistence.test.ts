// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { useGameStore } from '../../store/gameStore'
import { mergePersistedState, reviveGameStatistics } from '../../store/helpers/persistence'
import type { SavedGameStatistics } from '../../store/helpers/persistence'

function saved (dates: { gameStartTime?: unknown, gameEndTime?: unknown }): SavedGameStatistics {
  return { ...useGameStore.getState().gameStatistics, ...dates }
}

describe('reviveGameStatistics (#356)', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
  })

  it('turns ISO strings and epoch numbers back into Dates', () => {
    const revived = reviveGameStatistics(saved({
      gameStartTime: '2026-01-01T12:00:00.000Z',
      gameEndTime: Date.UTC(2026, 0, 1, 13)
    }))

    expect(revived.gameStartTime).toEqual(new Date('2026-01-01T12:00:00.000Z'))
    expect(revived.gameEndTime).toEqual(new Date('2026-01-01T13:00:00.000Z'))
  })

  it('keeps Dates that are already Dates', () => {
    const start = new Date(2026, 0, 1)
    expect(reviveGameStatistics(saved({ gameStartTime: start })).gameStartTime).toBe(start)
  })

  it('leaves an unfinished game without an end time', () => {
    const revived = reviveGameStatistics(saved({ gameStartTime: new Date(), gameEndTime: undefined }))
    expect('gameEndTime' in revived).toBe(false)
  })

  it('restarts the clock when neither saved time can be read', () => {
    const before = Date.now()
    for (const bad of ['not a date', null, {}, new Date(Number.NaN)]) {
      const revived = reviveGameStatistics(saved({ gameStartTime: bad, gameEndTime: 'garbage' }))
      expect(revived.gameStartTime.getTime()).toBeGreaterThanOrEqual(before)
      expect(revived.gameEndTime).toBeUndefined()
    }
  })

  it('falls back to the end time when only the start time is unreadable, so the duration is not negative', () => {
    const revived = reviveGameStatistics(saved({ gameStartTime: 'garbage', gameEndTime: '2026-01-01T13:00:00.000Z' }))

    expect(revived.gameStartTime).toEqual(new Date('2026-01-01T13:00:00.000Z'))
    expect(revived.gameEndTime).toEqual(new Date('2026-01-01T13:00:00.000Z'))
  })

  it('keeps the other statistics', () => {
    const revived = reviveGameStatistics({ ...saved({ gameStartTime: new Date() }), totalTurns: 42 })
    expect(revived.totalTurns).toBe(42)
  })
})

describe('mergePersistedState (#356)', () => {
  it('returns the current state when there is no save', () => {
    const current = useGameStore.getState()
    expect(mergePersistedState(undefined, current)).toEqual(current)
  })

  it('overlays a save without statistics unchanged', () => {
    const current = useGameStore.getState()
    const merged = mergePersistedState({ roundNumber: 7 }, current)
    expect(merged.roundNumber).toBe(7)
    expect(merged.gameStatistics).toBe(current.gameStatistics)
  })

  it('revives the statistics dates in a save', () => {
    const current = useGameStore.getState()
    const merged = mergePersistedState({ gameStatistics: saved({ gameStartTime: '2026-01-01T12:00:00.000Z' }) }, current)
    expect(merged.gameStatistics.gameStartTime).toEqual(new Date('2026-01-01T12:00:00.000Z'))
  })
})
