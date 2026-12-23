// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, vi } from 'vitest'
import { useGameStore } from '../../store/gameStore'
import { DEFAULT_SEATS, getPlayer, getPlayerByName, setUpGame } from './storeHelpers'

describe('storeHelpers - setUpGame', () => {
  it('seats Stalin then Ann and Ben, with Ann to play', () => {
    const { stalinId, playerIds } = setUpGame()
    const state = useGameStore.getState()

    expect(stalinId).toBe('player-0')
    expect(playerIds).toEqual(['player-1', 'player-2'])
    expect(state.players.map((p) => [p.name, p.piece, p.isStalin])).toEqual([
      ['Stalin', null, true],
      ...DEFAULT_SEATS.map((s) => [s.name, s.piece, false])
    ])
    expect(state.gamePhase).toBe('playing')
    expect(state.currentPlayerIndex).toBe(1)
    expect(state.turnPhase).toBe('pre-roll')
    expect(state.pendingAction).toBeNull()
    expect(state.isRolling).toBe(false)
  })

  it('seats the given players in order', () => {
    const { playerIds } = setUpGame({
      players: [
        { name: 'Cat', piece: 'sickle' },
        { name: 'Dan', piece: 'redStar' },
        { name: 'Eve', piece: null }
      ]
    })

    expect(playerIds.map((id) => getPlayer(id).name)).toEqual(['Cat', 'Dan', 'Eve'])
    // initializePlayers rules still apply, such as the Red Star's starting rank
    expect(getPlayerByName('Dan').rank).toBe('partyMember')
  })

  it('applies state overrides last', () => {
    setUpGame({
      state: {
        currentPlayerIndex: 2,
        turnPhase: 'resolving',
        pendingAction: { type: 'breadline-contribution', data: { playerId: 'player-2' } }
      }
    })
    const state = useGameStore.getState()

    expect(state.currentPlayerIndex).toBe(2)
    expect(state.turnPhase).toBe('resolving')
    expect(state.pendingAction?.type).toBe('breadline-contribution')
  })

  it('starts from a clean store each time', () => {
    setUpGame({ state: { roundNumber: 7 } })
    useGameStore.getState().updatePlayer('player-1', { rubles: 1 })

    setUpGame()

    expect(useGameStore.getState().roundNumber).toBe(1)
    expect(getPlayer('player-1').rubles).toBe(1500)
  })

  it('restores actions a previous test stubbed', () => {
    const endTurn = vi.fn()
    setUpGame({ state: { endTurn } })
    expect(useGameStore.getState().endTurn).toBe(endTurn)

    setUpGame()

    expect(useGameStore.getState().endTurn).not.toBe(endTurn)
    useGameStore.getState().endTurn()
    expect(endTurn).not.toHaveBeenCalled()
  })
})

describe('storeHelpers - getPlayer and getPlayerByName', () => {
  it('read the latest state, not a snapshot', () => {
    setUpGame()
    useGameStore.getState().updatePlayer('player-2', { rubles: 42 })

    expect(getPlayer('player-2').rubles).toBe(42)
    expect(getPlayerByName('Ben').rubles).toBe(42)
  })

  it('throw when there is no such player', () => {
    setUpGame()

    expect(() => getPlayer('player-9')).toThrow('No player with id player-9')
    expect(() => getPlayerByName('Zed')).toThrow('No player named Zed')
  })
})
