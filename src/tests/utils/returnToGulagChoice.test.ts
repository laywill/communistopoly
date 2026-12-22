// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { endGulagEscapeAttempt, returnToGulagChoice } from '../../utils/returnToGulagChoice'
import { useGameStore } from '../../store/gameStore'

describe('returnToGulagChoice', () => {
  let prisonerId = ''

  beforeEach(() => {
    const store = useGameStore.getState()
    store.resetGame()
    store.initializePlayers([
      { name: 'Ann', piece: 'hammer', isStalin: false },
      { name: 'Ben', piece: 'sickle', isStalin: false }
    ])
    prisonerId = useGameStore.getState().players[0].id
    useGameStore.getState().updatePlayer(prisonerId, { inGulag: true })
    useGameStore.setState({
      currentPlayerIndex: 0,
      turnPhase: 'pre-roll',
      pendingAction: { type: 'voucher-request', data: { prisonerId } }
    })
  })

  it("returns the prisoner to the escape choice during their Gulag turn", () => {
    returnToGulagChoice(prisonerId)

    expect(useGameStore.getState().pendingAction).toEqual({
      type: 'gulag-escape-choice',
      data: { playerId: prisonerId }
    })
  })

  it('just closes when the player is not in the Gulag', () => {
    useGameStore.getState().updatePlayer(prisonerId, { inGulag: false })

    returnToGulagChoice(prisonerId)

    expect(useGameStore.getState().pendingAction).toBeNull()
  })

  it("just closes when it is not the player's turn", () => {
    useGameStore.setState({ currentPlayerIndex: 1 })

    returnToGulagChoice(prisonerId)

    expect(useGameStore.getState().pendingAction).toBeNull()
  })
})

describe('endGulagEscapeAttempt', () => {
  let prisonerId = ''

  beforeEach(() => {
    const store = useGameStore.getState()
    store.resetGame()
    store.initializePlayers([
      { name: 'Ann', piece: 'hammer', isStalin: false },
      { name: 'Ben', piece: 'sickle', isStalin: false }
    ])
    prisonerId = useGameStore.getState().players[0].id
    useGameStore.getState().updatePlayer(prisonerId, { inGulag: true })
    useGameStore.setState({
      currentPlayerIndex: 0,
      turnPhase: 'pre-roll',
      pendingAction: { type: 'bribe-stalin', data: { playerId: prisonerId } }
    })
  })

  it("uses up the prisoner's turn, so the normal END TURN appears", () => {
    endGulagEscapeAttempt(prisonerId)

    const state = useGameStore.getState()
    expect(state.pendingAction).toBeNull()
    expect(state.turnPhase).toBe('post-turn')
  })

  it("leaves someone else's turn alone", () => {
    useGameStore.setState({ currentPlayerIndex: 1 })

    endGulagEscapeAttempt(prisonerId)

    expect(useGameStore.getState().pendingAction).toBeNull()
    expect(useGameStore.getState().turnPhase).toBe('pre-roll')
  })

  it('leaves the turn alone once the player is out of the Gulag', () => {
    useGameStore.getState().updatePlayer(prisonerId, { inGulag: false })

    endGulagEscapeAttempt(prisonerId)

    expect(useGameStore.getState().turnPhase).toBe('pre-roll')
  })
})
