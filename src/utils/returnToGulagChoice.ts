// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { useGameStore } from '../store/gameStore'

/**
 * Whether it is still the prisoner's own Gulag turn, before anything else has
 * moved it on. Prisoners have no Roll button and the escape choice only opens
 * at the start of the turn, so in this state they have nothing to press.
 */
function isTheirGulagTurn (playerId: string): boolean {
  const state = useGameStore.getState()
  const player = state.players.find((p) => p.id === playerId)
  return player?.inGulag === true &&
    state.players[state.currentPlayerIndex].id === playerId &&
    state.turnPhase === 'pre-roll'
}

/**
 * Cancel action for the Gulag escape sub-options (voucher, inform, bribe).
 *
 * Simply clearing the pending action would leave the prisoner with nothing to
 * press. If it is still the prisoner's pre-roll Gulag turn, cancelling returns
 * them to the escape choice; otherwise it just closes.
 */
export function returnToGulagChoice (playerId: string): void {
  useGameStore.getState().setPendingAction(
    isTheirGulagTurn(playerId) ? { type: 'gulag-escape-choice', data: { playerId } } : null
  )
}

/**
 * Closes a Gulag escape sub-option whose attempt failed or is left with
 * Stalin: a declined voucher, an inform found innocent, or a submitted bribe.
 *
 * The attempt uses up the turn, as paying or rolling does, so the turn moves to
 * `post-turn` and the normal END TURN button appears. Without this the prisoner
 * would be left at `pre-roll` with nothing to press. A bribe Stalin answers
 * later releases the prisoner without touching whoever's turn it is then.
 */
export function endGulagEscapeAttempt (playerId: string): void {
  const endsTurn = isTheirGulagTurn(playerId)
  useGameStore.setState(endsTurn ? { pendingAction: null, turnPhase: 'post-turn' } : { pendingAction: null })
}
