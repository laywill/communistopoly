// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { useGameStore } from '../../../store/gameStore'
import type { GameStore } from '../../../store/types/storeTypes'
import type { Player } from '../../../types/game'

const getPlayer = (id: string): Player => {
  const player = useGameStore.getState().players.find(p => p.id === id)
  if (player == null) throw new Error(`No player ${id}`)
  return player
}

const patchPlayer = (id: string, updates: Partial<Player>): void => {
  useGameStore.setState(state => ({
    players: state.players.map(p => p.id === id ? { ...p, ...updates } : p)
  }))
}

const lastLog = (): string => {
  const log = useGameStore.getState().gameLog
  return log[log.length - 1].message
}

describe('social slices - branch coverage', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    useGameStore.getState().initializePlayers([
      { name: 'Ivan', piece: 'sickle', isStalin: false },
      { name: 'Olga', piece: 'tank', isStalin: false },
      { name: 'Pavel', piece: 'statueOfLenin', isStalin: false },
      { name: 'Stalin', piece: null, isStalin: true }
    ])
  })

  describe('gulagSlice guards for unknown players', () => {
    it('sendToGulag, checkRedStarExecutionAfterGulagRelease and attemptGulagEscape ignore an unknown player', () => {
      useGameStore.setState({ turnPhase: 'resolving' })
      const before = useGameStore.getState()

      useGameStore.getState().sendToGulag('ghost', 'stalinDecree')
      useGameStore.getState().checkRedStarExecutionAfterGulagRelease('ghost')
      useGameStore.getState().attemptGulagEscape('ghost', 'pay')

      const after = useGameStore.getState()
      expect(after.players).toBe(before.players)
      expect(after.gameLog).toBe(before.gameLog)
      expect(after.turnPhase).toBe('resolving')
    })

    it('attemptGulagEscape ignores a player who is not in the Gulag', () => {
      useGameStore.getState().attemptGulagEscape('player-0', 'pay')

      expect(getPlayer('player-0').rubles).toBe(1500)
      expect(getPlayer('player-0').inGulag).toBe(false)
    })
  })

  describe('tribunalSlice.renderTribunalVerdict()', () => {
    it('does nothing when the accused is no longer a player', () => {
      useGameStore.setState({
        activeTribunal: {
          id: 'tribunal-1',
          accuserId: 'player-0',
          accusedId: 'ghost',
          crime: 'Hoarding grain',
          phase: 'judgement',
          phaseStartTime: new Date(),
          witnessesFor: [],
          witnessesAgainst: [],
          requiredWitnesses: 0
        }
      })
      const logBefore = useGameStore.getState().gameLog

      useGameStore.getState().renderTribunalVerdict('guilty')

      const state = useGameStore.getState()
      expect(state.activeTribunal?.id).toBe('tribunal-1')
      expect(state.gameLog).toBe(logBefore)
      expect(getPlayer('player-0').inGulag).toBe(false)
    })
  })

  describe('voucherSlice', () => {
    it('checkVoucherConsequences leaves a voucher active when the voucher player no longer exists', () => {
      useGameStore.setState({
        activeVouchers: [{ id: 'v1', prisonerId: 'player-0', voucherId: 'ghost', expiresAtRound: 5, isActive: true }]
      })

      useGameStore.getState().checkVoucherConsequences('player-0', 'enemyOfState')

      expect(useGameStore.getState().activeVouchers[0].isActive).toBe(true)
    })

    it('expireVouchers deactivates an expired voucher even when the voucher player no longer exists', () => {
      useGameStore.setState({
        roundNumber: 6,
        activeVouchers: [{ id: 'v1', prisonerId: 'player-0', voucherId: 'ghost', expiresAtRound: 5, isActive: true }]
      })
      const playersBefore = useGameStore.getState().players

      useGameStore.getState().expireVouchers()

      expect(useGameStore.getState().activeVouchers[0].isActive).toBe(false)
      expect(useGameStore.getState().players).toBe(playersBefore)
    })
  })

  describe('confessionSlice.reviewConfession()', () => {
    it('only marks the reviewed confession, leaving others untouched', () => {
      patchPlayer('player-0', { inGulag: true, position: 10 })
      patchPlayer('player-1', { inGulag: true, position: 10 })
      const other = { id: 'c2', prisonerId: 'player-1', confession: 'I hid a potato', timestamp: new Date(), reviewed: false }
      useGameStore.setState({
        confessions: [
          { id: 'c1', prisonerId: 'player-0', confession: 'I doubted the Plan', timestamp: new Date(), reviewed: false },
          other
        ]
      })

      useGameStore.getState().reviewConfession('c1', false)

      const [first, second] = useGameStore.getState().confessions
      expect(first).toMatchObject({ id: 'c1', reviewed: true, accepted: false })
      expect(second).toBe(other)
    })
  })

  describe('propertyAbilitiesSlice approvals with unknown players', () => {
    it('approveSiberianCampsAbility clears the pending action when the target is unknown', () => {
      useGameStore.setState({ pendingAction: { type: 'siberian-camps-approval' } })

      useGameStore.getState().approveSiberianCampsAbility('player-0', 'ghost', true)

      expect(useGameStore.getState().pendingAction).toBeNull()
      expect(getPlayer('player-0').hasUsedSiberianCampsGulag).toBe(false)
    })

    it('approveMinistryTruthRewrite clears the pending action when the custodian is unknown', () => {
      useGameStore.setState({ pendingAction: { type: 'ministry-truth-approval' } })
      const logBefore = useGameStore.getState().gameLog

      useGameStore.getState().approveMinistryTruthRewrite('ghost', 'All dice are sixes', true)

      expect(useGameStore.getState().pendingAction).toBeNull()
      expect(useGameStore.getState().gameLog).toBe(logBefore)
    })
  })

  describe('pieceAbilitiesSlice.tankRequisition()', () => {
    it('changes only the Tank and the target, leaving bystanders untouched', () => {
      const bystander = getPlayer('player-2')

      useGameStore.getState().tankRequisition('player-1', 'player-0')

      expect(getPlayer('player-1').rubles).toBe(1550)
      expect(getPlayer('player-0').rubles).toBe(1450)
      expect(getPlayer('player-2')).toBe(bystander)
    })
  })

  describe('specialDecreesSlice', () => {
    it('resolveGreatPurge ignores votes for a player who does not exist (#346)', () => {
      useGameStore.getState().initiateGreatPurge()
      // Recorded directly, as voteInGreatPurge would refuse them
      useGameStore.setState(state => ({
        activeGreatPurge: state.activeGreatPurge && {
          ...state.activeGreatPurge,
          votes: { 'player-0': 'ghost', 'player-1': 'ghost' }
        }
      }))

      useGameStore.getState().resolveGreatPurge()

      expect(lastLog()).toBe('The Great Purge ended with no valid votes cast. The Party is watching...')
      expect(useGameStore.getState().activeGreatPurge).toBeNull()
      expect(useGameStore.getState().players.some(p => p.inGulag)).toBe(false)
    })

    describe('resolveFiveYearPlan() failure when the Gulag cannot take anyone', () => {
      // Every current Gulag path punishes the poorest player, so these tests
      // substitute sendToGulag to exercise the fallbacks the slice keeps for
      // future immunities.
      let originalSendToGulag: GameStore['sendToGulag']

      beforeEach(() => {
        originalSendToGulag = useGameStore.getState().sendToGulag
        useGameStore.getState().initiateFiveYearPlan(1000, 10)
      })

      afterEach(() => {
        useGameStore.setState({ sendToGulag: originalSendToGulag })
      })

      it('logs that every player was protected when nobody could be punished', () => {
        useGameStore.setState({ sendToGulag: () => { /* every player protected */ } })

        useGameStore.getState().resolveFiveYearPlan()

        expect(lastLog()).toBe('Five-Year Plan FAILED! No player could be sent to the Gulag (all protected).')
        expect(useGameStore.getState().activeFiveYearPlan).toBeNull()
      })

      it('reports elimination when the punishment eliminated the poorest player', () => {
        patchPlayer('player-2', { rubles: 10 })
        useGameStore.setState({
          sendToGulag: (playerId) => { useGameStore.getState().eliminatePlayer(playerId, 'execution') }
        })

        useGameStore.getState().resolveFiveYearPlan()

        expect(getPlayer('player-2').isEliminated).toBe(true)
        expect(useGameStore.getState().gameLog.some(e =>
          e.message === 'Five-Year Plan FAILED! Pavel (poorest player) has been eliminated for sabotage.'
        )).toBe(true)
      })
    })
  })
})
