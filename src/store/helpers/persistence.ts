// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import type { GameStatistics } from '../../types/game'
import type { GameStore } from '../types/storeTypes'

/**
 * Game statistics as read back from a save: the Date fields come back as
 * whatever JSON held (normally an ISO string), not as Dates.
 */
export type SavedGameStatistics = Omit<GameStatistics, 'gameStartTime' | 'gameEndTime'> & {
  gameStartTime?: unknown
  gameEndTime?: unknown
}

/**
 * Turns a saved timestamp back into a Date. `persist` saves a Date through
 * JSON.stringify, so it comes back as an ISO string. Returns undefined for
 * anything that is not a valid time.
 */
function reviveDate (value: unknown): Date | undefined {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : value
  if (typeof value !== 'string' && typeof value !== 'number') return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date
}

/**
 * Restores the Date fields of saved game statistics (#356). A start time that
 * cannot be read falls back to the end time, so a finished game shows a zero
 * duration rather than a negative one, and otherwise restarts the game clock
 * rather than leaving a value that crashes `checkGameEnd`.
 */
export function reviveGameStatistics (stats: SavedGameStatistics): GameStatistics {
  const { gameStartTime: savedStartTime, gameEndTime: savedEndTime, ...rest } = stats
  const gameEndTime = reviveDate(savedEndTime)
  return {
    ...rest,
    gameStartTime: reviveDate(savedStartTime) ?? gameEndTime ?? new Date(),
    ...(gameEndTime ? { gameEndTime } : {})
  }
}

/** The part of the store `partialize` saves, as JSON brings it back. */
type SavedState = Omit<Partial<GameStore>, 'gameStatistics'> & {
  gameStatistics?: SavedGameStatistics
}

/**
 * Revives a saved timestamp that the types promise is a Date (#359). One that
 * cannot be read becomes the time of the reload: nothing reads these for
 * game rules, and a Date is safer than leaving a value that throws.
 */
function reviveDateOrNow (value: unknown): Date {
  return reviveDate(value) ?? new Date()
}

/** Revives the `timestamp` of each entry in a saved list. */
function reviveTimestamps<T extends { timestamp: Date }> (items: T[]): T[] {
  return items.map((item) => ({ ...item, timestamp: reviveDateOrNow(item.timestamp) }))
}

/**
 * Revives every other saved Date (#359): log, bribe, confession and
 * denouncement timestamps, and the tribunal, Great Purge and Five-Year Plan
 * dates. Returns only the fields the save holds, so the merge leaves the rest
 * of the current state alone; a saved null stays null.
 */
function reviveSavedDates (saved: Omit<SavedState, 'gameStatistics'>): Partial<GameStore> {
  const { gameLog, pendingBribes, confessions, denouncementsThisRound, activeTribunal, activeGreatPurge, activeFiveYearPlan } = saved
  return {
    ...(Array.isArray(gameLog) ? { gameLog: reviveTimestamps(gameLog) } : {}),
    ...(Array.isArray(pendingBribes) ? { pendingBribes: reviveTimestamps(pendingBribes) } : {}),
    ...(Array.isArray(confessions) ? { confessions: reviveTimestamps(confessions) } : {}),
    ...(Array.isArray(denouncementsThisRound) ? { denouncementsThisRound: reviveTimestamps(denouncementsThisRound) } : {}),
    ...(activeTribunal ? { activeTribunal: { ...activeTribunal, phaseStartTime: reviveDateOrNow(activeTribunal.phaseStartTime) } } : {}),
    ...(activeGreatPurge ? { activeGreatPurge: { ...activeGreatPurge, timestamp: reviveDateOrNow(activeGreatPurge.timestamp) } } : {}),
    ...(activeFiveYearPlan
      ? {
          activeFiveYearPlan: {
            ...activeFiveYearPlan,
            deadline: reviveDateOrNow(activeFiveYearPlan.deadline),
            startTime: reviveDateOrNow(activeFiveYearPlan.startTime)
          }
        }
      : {})
  }
}

/**
 * `persist` merge: the default shallow merge, plus reviving the saved Dates,
 * which JSON brings back as strings. `persisted` is undefined when there is no save.
 */
export function mergePersistedState (persisted: unknown, current: GameStore): GameStore {
  const { gameStatistics, ...saved } = (persisted ?? {}) as SavedState
  return {
    ...current,
    ...saved,
    ...reviveSavedDates(saved),
    ...(gameStatistics ? { gameStatistics: reviveGameStatistics(gameStatistics) } : {})
  }
}
