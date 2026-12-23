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

describe('mergePersistedState - other saved timestamps (#359)', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
  })

  const ISO = '2026-01-01T12:00:00.000Z'

  it('revives timestamps in saved lists, keeping the rest of each entry', () => {
    const current = useGameStore.getState()
    const merged = mergePersistedState({
      gameLog: [{ id: 'log-1', timestamp: ISO, type: 'system', message: 'Saved' }],
      pendingBribes: [{ id: 'bribe-1', playerId: 'p', amount: 50, reason: 'gulag', timestamp: ISO }],
      confessions: [{ id: 'conf-1', prisonerId: 'p', confession: 'c', timestamp: ISO, reviewed: false }],
      denouncementsThisRound: [{ id: 'den-1', accuserId: 'a', accusedId: 'b', crime: 'c', timestamp: ISO, roundNumber: 1 }]
    }, current)

    expect(merged.gameLog[0]).toEqual({ id: 'log-1', timestamp: new Date(ISO), type: 'system', message: 'Saved' })
    expect(merged.pendingBribes[0].timestamp).toEqual(new Date(ISO))
    expect(merged.confessions[0].timestamp).toEqual(new Date(ISO))
    expect(merged.denouncementsThisRound[0].timestamp).toEqual(new Date(ISO))
  })

  it('revives the tribunal, purge and Five-Year Plan dates', () => {
    const current = useGameStore.getState()
    const merged = mergePersistedState({
      activeTribunal: { id: 't', accuserId: 'a', accusedId: 'b', crime: 'c', phase: 'defence', phaseStartTime: ISO, witnessesFor: [], witnessesAgainst: [], requiredWitnesses: 1 },
      activeGreatPurge: { isActive: true, votes: { a: 'b' }, timestamp: ISO },
      activeFiveYearPlan: { isActive: true, target: 500, collected: 20, deadline: '2026-01-01T13:00:00.000Z', startTime: ISO }
    }, current)

    expect(merged.activeTribunal?.phaseStartTime).toEqual(new Date(ISO))
    expect(merged.activeTribunal?.phase).toBe('defence')
    expect(merged.activeGreatPurge).toEqual({ isActive: true, votes: { a: 'b' }, timestamp: new Date(ISO) })
    expect(merged.activeFiveYearPlan?.startTime).toEqual(new Date(ISO))
    expect(merged.activeFiveYearPlan?.deadline).toEqual(new Date('2026-01-01T13:00:00.000Z'))
    expect(merged.activeFiveYearPlan?.collected).toBe(20)
  })

  it('falls back to the time of the reload for a timestamp that cannot be read', () => {
    const before = Date.now()
    const merged = mergePersistedState({
      gameLog: [{ id: 'log-1', timestamp: 'not a date', type: 'system', message: 'Saved' }],
      activeGreatPurge: { isActive: true, votes: {} }
    }, useGameStore.getState())

    expect(merged.gameLog[0].timestamp).toBeInstanceOf(Date)
    expect(merged.gameLog[0].timestamp.getTime()).toBeGreaterThanOrEqual(before)
    expect(merged.activeGreatPurge?.timestamp).toBeInstanceOf(Date)
    expect(merged.activeGreatPurge?.timestamp.getTime()).toBeGreaterThanOrEqual(before)
  })

  it('keeps saved nulls, and leaves state the save does not mention alone', () => {
    const current = useGameStore.getState()
    const merged = mergePersistedState({ activeTribunal: null, activeGreatPurge: null, activeFiveYearPlan: null }, current)

    expect(merged.activeTribunal).toBeNull()
    expect(merged.activeGreatPurge).toBeNull()
    expect(merged.activeFiveYearPlan).toBeNull()
    expect(merged.gameLog).toBe(current.gameLog)
  })
})

describe('mergePersistedState - a malformed save (#359 review)', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
  })

  it('does not throw on list entries or decree records that are not objects, and keeps the readable ones', () => {
    const ISO = '2026-01-01T12:00:00.000Z'
    const merge = () => mergePersistedState({
      gameLog: [null, 'junk', { id: 'log-1', timestamp: ISO, type: 'system', message: 'Saved' }],
      activeTribunal: 'junk',
      activeGreatPurge: 42,
      activeFiveYearPlan: true
    }, useGameStore.getState())

    expect(merge).not.toThrow()
    const merged = merge()
    expect(merged.gameLog).toEqual([{ id: 'log-1', timestamp: new Date(ISO), type: 'system', message: 'Saved' }])
    expect(merged.activeTribunal).toBeNull()
    expect(merged.activeGreatPurge).toBeNull()
    expect(merged.activeFiveYearPlan).toBeNull()
  })
})
