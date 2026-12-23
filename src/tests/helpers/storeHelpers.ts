// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { useGameStore } from '../../store/gameStore'
import type { Player, PieceType } from '../../types/game'

type StoreState = ReturnType<typeof useGameStore.getState>

/** A non-Stalin seat at the table. */
export interface SeatSpec {
  name: string
  piece: PieceType | null
}

/** Ann and Ben, the two players most component tests need besides Stalin. */
export const DEFAULT_SEATS: readonly SeatSpec[] = [
  { name: 'Ann', piece: 'hammer' },
  { name: 'Ben', piece: 'tank' }
]

export interface SetUpGameOptions {
  /** Non-Stalin players in seat order. Defaults to {@link DEFAULT_SEATS}. */
  players?: readonly SeatSpec[]
  /** Store fields to override once the game is playing, e.g. `turnPhase` or `pendingAction`. */
  state?: Partial<StoreState>
}

export interface GameIds {
  stalinId: string
  /** Non-Stalin player ids in seat order: `playerIds[0]` is the first player after Stalin. */
  playerIds: string[]
}

/**
 * Reset the store and start a game the way the set-up screen does: Stalin at
 * index 0 (`player-0`), then the given players (`player-1`, `player-2`, ...).
 * The first player after Stalin is the current player, with nothing pending.
 * `state` is applied last, so it can override any of that.
 *
 * The whole store is replaced with its initial state first, actions included,
 * so an action a previous test stubbed through `state` does not leak into the
 * next one. `resetGame` alone only resets data.
 */
export function setUpGame (options: SetUpGameOptions = {}): GameIds {
  const { players = DEFAULT_SEATS, state = {} } = options
  useGameStore.setState(useGameStore.getInitialState(), true)
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    ...players.map((p) => ({ name: p.name, piece: p.piece, isStalin: false }))
  ])
  // initializePlayers makes the first seat after Stalin current; the rest are store defaults
  useGameStore.setState({ gamePhase: 'playing', ...state })
  const all = useGameStore.getState().players
  return {
    stalinId: all[0].id,
    playerIds: all.slice(1).map((p) => p.id)
  }
}

/** The player with this id, read fresh from the store. Throws if there is none. */
export function getPlayer (id: string): Player {
  const player = useGameStore.getState().players.find((p) => p.id === id)
  if (!player) throw new Error(`No player with id ${id}`)
  return player
}

/** The player with this name, read fresh from the store. Throws if there is none. */
export function getPlayerByName (name: string): Player {
  const player = useGameStore.getState().players.find((p) => p.name === name)
  if (!player) throw new Error(`No player named ${name}`)
  return player
}
