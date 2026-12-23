// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import type { GameStatistics } from '../../types/game'
import type { GameStore } from '../types/storeTypes'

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
 * cannot be read restarts the game clock rather than leaving a value that
 * crashes `checkGameEnd`.
 */
export function reviveGameStatistics (stats: GameStatistics): GameStatistics {
  const { gameEndTime: savedEndTime, ...rest } = stats
  const gameEndTime = reviveDate(savedEndTime)
  return {
    ...rest,
    gameStartTime: reviveDate(stats.gameStartTime) ?? new Date(),
    ...(gameEndTime ? { gameEndTime } : {})
  }
}

/**
 * `persist` merge: the default shallow merge, plus reviving the saved game
 * statistics dates. `persisted` is undefined when there is no save.
 */
export function mergePersistedState (persisted: unknown, current: GameStore): GameStore {
  const saved = (persisted ?? {}) as Partial<GameStore>
  return {
    ...current,
    ...saved,
    ...(saved.gameStatistics ? { gameStatistics: reviveGameStatistics(saved.gameStatistics) } : {})
  }
}
