// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { useEffect, useState } from 'react'
import { useGameStore } from '../store/gameStore'
import { warnSoftLockGuard } from '../utils/softLockGuard'

/** How long the turn must sit unresolved before the escape hatch appears. */
export const STRANDED_TURN_DELAY_MS = 1500

/**
 * Safety net: detects a turn the player has no button to move on from, so
 * callers can offer END TURN instead of soft-locking the game. No normal flow
 * should rely on it. Each time it fires it logs a `[soft-lock guard]` warning
 * and the play-test harness fails the run:
 *
 * - stuck in `resolving` with no pending action (a modal closed without
 *   moving the turn on to `post-turn`)
 * - a Gulag prisoner at `pre-roll` with no pending action. Prisoners have no
 *   Roll button and the escape choice only opens at the start of the turn.
 *   Escape sub-options must end with `endGulagEscapeAttempt` or
 *   `returnToGulagChoice` to avoid this.
 * - a Gulag prisoner in `moving` with no pending action (a stray dice
 *   completion), since FINISH MOVING is hidden for prisoners
 *
 * The flag only turns on after a short delay so it never flashes during the
 * normal, momentary gaps (landing on a space before its modal opens, or the
 * start of a Gulag turn before the escape choice appears).
 */
export function useStrandedTurn (): boolean {
  const isUnresolved = useGameStore((state) => {
    if (state.gamePhase !== 'playing' || state.pendingAction !== null) return false
    if (state.turnPhase === 'resolving') return true
    const current = state.players[state.currentPlayerIndex] as (typeof state.players)[number] | undefined
    // Prisoners have no Roll or Finish Moving button
    return (state.turnPhase === 'pre-roll' || state.turnPhase === 'moving') && current?.inGulag === true
  })
  const [isStranded, setIsStranded] = useState(false)

  useEffect(() => {
    if (!isUnresolved) {
      setIsStranded(false)
      return
    }
    const timer = setTimeout(() => {
      const { turnPhase, players, currentPlayerIndex } = useGameStore.getState()
      const current = players[currentPlayerIndex] as (typeof players)[number] | undefined
      warnSoftLockGuard(
        `${current?.name ?? 'The current player'} has no way to move on from "${turnPhase}"; offering END TURN`
      )
      setIsStranded(true)
    }, STRANDED_TURN_DELAY_MS)
    return () => { clearTimeout(timer) }
  }, [isUnresolved])

  return isStranded
}
