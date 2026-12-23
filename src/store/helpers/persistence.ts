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

/**
 * A saved entry is usable only if it is an object. Anything else comes from a
 * damaged or hand-edited save; reading a field of it would throw inside
 * `merge`, and `persist` would then drop the whole save.
 */
function isRecord (value: unknown): value is object {
  return typeof value === 'object' && value !== null
}

/** Revives the `timestamp` of each entry in a saved list, dropping entries that aren't objects. */
function reviveTimestamps<T extends { timestamp: Date }> (items: T[]): T[] {
  return items.filter(isRecord).map((item) => ({ ...item, timestamp: reviveDateOrNow(item.timestamp) }))
}

/** Revives a saved decree record; one that isn't an object becomes null (none active). */
function reviveRecord<T extends object> (record: T, revive: (record: T) => T): T | null {
  return isRecord(record) ? revive(record) : null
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
    ...(activeTribunal != null
      ? { activeTribunal: reviveRecord(activeTribunal, (t) => ({ ...t, phaseStartTime: reviveDateOrNow(t.phaseStartTime) })) }
      : {}),
    ...(activeGreatPurge != null
      ? { activeGreatPurge: reviveRecord(activeGreatPurge, (p) => ({ ...p, timestamp: reviveDateOrNow(p.timestamp) })) }
      : {}),
    ...(activeFiveYearPlan != null
      ? {
          activeFiveYearPlan: reviveRecord(activeFiveYearPlan, (plan) => ({
            ...plan,
            deadline: reviveDateOrNow(plan.deadline),
            startTime: reviveDateOrNow(plan.startTime)
          }))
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
