// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { useEffect, useState } from 'react'
import { useGameStore } from '../store/gameStore'

/** How long the turn must sit unresolved before the escape hatch appears. */
export const STRANDED_TURN_DELAY_MS = 1500

/**
 * Detects a turn that is stuck in the `resolving` phase with no pending action
 * to resolve it. Normally a modal moves the turn on to `post-turn`; if a modal
 * is ever closed without doing so, the player would have no Roll or End Turn
 * button and the game would soft-lock. Callers use this to offer END TURN.
 *
 * The flag only turns on after a short delay so it never flashes during the
 * normal, momentary gap between landing on a space and its modal opening.
 */
export function useStrandedTurn (): boolean {
  const isUnresolved = useGameStore(
    (state) => state.gamePhase === 'playing' && state.turnPhase === 'resolving' && state.pendingAction === null
  )
  const [isStranded, setIsStranded] = useState(false)

  useEffect(() => {
    if (!isUnresolved) {
      setIsStranded(false)
      return
    }
    const timer = setTimeout(() => { setIsStranded(true) }, STRANDED_TURN_DELAY_MS)
    return () => { clearTimeout(timer) }
  }, [isUnresolved])

  return isStranded
}
