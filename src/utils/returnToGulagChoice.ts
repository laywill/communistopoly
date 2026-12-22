// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { useGameStore } from '../store/gameStore'

/**
 * Cancel action for the Gulag escape sub-options (voucher, inform, bribe).
 *
 * The Gulag choice modal only opens at the start of a prisoner's turn, and
 * prisoners have no Roll button, so simply clearing the pending action would
 * leave them with nothing to press. If it is still the prisoner's pre-roll
 * Gulag turn, cancelling returns them to the escape choice; otherwise (e.g. a
 * bribe raised outside the Gulag) it just closes.
 */
export function returnToGulagChoice (playerId: string): void {
  const state = useGameStore.getState()
  const player = state.players.find((p) => p.id === playerId)
  const isTheirGulagTurn =
    player?.inGulag === true &&
    state.players[state.currentPlayerIndex].id === playerId &&
    state.turnPhase === 'pre-roll'

  state.setPendingAction(
    isTheirGulagTurn ? { type: 'gulag-escape-choice', data: { playerId } } : null
  )
}
