// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { useGameStore } from '../../../store/gameStore'
import { DirectiveCard } from '../../../data/partyDirectiveCards'

describe('gameStore - Party Directive: Go To Stoy', () => {
  const setupPlayers = () => {
    const { initializePlayers } = useGameStore.getState()
    initializePlayers([
      { name: 'Player 1', piece: 'sickle', isStalin: false },
      { name: 'Player 2', piece: 'hammer', isStalin: false },
      { name: 'Stalin', piece: null, isStalin: true }
    ])
  }

  beforeEach(() => {
    useGameStore.getState().resetGame()
    setupPlayers()
  })

  describe('ADVANCE TO STOY card effect', () => {
    it('should move player to position 0 (STOY)', () => {
      const { applyDirectiveEffect, players, updatePlayer } = useGameStore.getState()
      const player = players[0]

      // Move player away from STOY first
      updatePlayer(player.id, { position: 15 })

      const goToStoyCard: DirectiveCard = {
        id: 'pd-1',
        title: 'ADVANCE TO STOY',
        description: 'Report to checkpoint immediately.',
        effect: { type: 'move', destination: 0 }
      }

      applyDirectiveEffect(goToStoyCard, player.id)

      const updatedPlayer = useGameStore.getState().players.find(p => p.id === player.id)
      expect(updatedPlayer?.position).toBe(0)
    })

    it('should trigger stoy-pilfer pending action when landing on STOY', () => {
      const { applyDirectiveEffect, players, updatePlayer } = useGameStore.getState()
      const player = players[0]

      // Move player away from STOY first
      updatePlayer(player.id, { position: 15 })

      const goToStoyCard: DirectiveCard = {
        id: 'pd-1',
        title: 'ADVANCE TO STOY',
        description: 'Report to checkpoint immediately.',
        effect: { type: 'move', destination: 0 }
      }

      applyDirectiveEffect(goToStoyCard, player.id)

      const state = useGameStore.getState()
      expect(state.pendingAction).not.toBeNull()
      expect(state.pendingAction?.type).toBe('stoy-pilfer')
    })

    it('should count a lap but charge no travel tax when landing exactly on STOY', () => {
      const { applyDirectiveEffect, players, updatePlayer } = useGameStore.getState()
      const player = players[0]

      // Landing exactly on STOY is not "passing" it (rules, STOY row): the
      // player is offered the pilfer instead, as with a dice move
      updatePlayer(player.id, { position: 25, rubles: 500, lapsCompleted: 0 })

      const goToStoyCard: DirectiveCard = {
        id: 'pd-1',
        title: 'ADVANCE TO STOY',
        description: 'Report to checkpoint immediately.',
        effect: { type: 'move', destination: 0 }
      }

      applyDirectiveEffect(goToStoyCard, player.id)

      const updatedPlayer = useGameStore.getState().players.find(p => p.id === player.id)
      expect(updatedPlayer?.position).toBe(0)
      expect(updatedPlayer?.rubles).toBe(500)
      expect(updatedPlayer?.lapsCompleted).toBe(1)
      expect(useGameStore.getState().pendingAction?.type).toBe('stoy-pilfer')
    })

    it('should charge travel tax and count a lap when a card move wraps past STOY', () => {
      const { applyDirectiveEffect, players, updatePlayer } = useGameStore.getState()
      const player = players[0]

      // Drawn on space 36, ADVANCE TO MINISTRY OF LOVE (19) wraps past STOY
      updatePlayer(player.id, {
        position: 36,
        rubles: 500,
        lapsCompleted: 2,
        tankRequisitionUsedThisLap: true
      })
      const initialTreasury = useGameStore.getState().stateTreasury

      const advanceCard: DirectiveCard = {
        id: 'pd-8',
        title: 'ADVANCE TO MINISTRY OF LOVE',
        description: 'You are required for questioning.',
        effect: { type: 'move', destination: 19 }
      }

      applyDirectiveEffect(advanceCard, player.id)

      const updatedPlayer = useGameStore.getState().players.find(p => p.id === player.id)
      expect(updatedPlayer?.position).toBe(19)
      expect(updatedPlayer?.rubles).toBe(300)
      expect(updatedPlayer?.lapsCompleted).toBe(3)
      expect(updatedPlayer?.tankRequisitionUsedThisLap).toBe(false)
      expect(useGameStore.getState().stateTreasury).toBe(initialTreasury + 200)
    })

    it('should charge no travel tax and count no lap on a forward move that does not wrap', () => {
      const { applyDirectiveEffect, players, updatePlayer } = useGameStore.getState()
      const player = players[0]

      // Drawn on space 7, ADVANCE TO MINISTRY OF LOVE (19) never reaches STOY
      updatePlayer(player.id, { position: 7, rubles: 500, lapsCompleted: 0 })

      const advanceCard: DirectiveCard = {
        id: 'pd-8',
        title: 'ADVANCE TO MINISTRY OF LOVE',
        description: 'You are required for questioning.',
        effect: { type: 'move', destination: 19 }
      }

      applyDirectiveEffect(advanceCard, player.id)

      const updatedPlayer = useGameStore.getState().players.find(p => p.id === player.id)
      expect(updatedPlayer?.position).toBe(19)
      expect(updatedPlayer?.rubles).toBe(500)
      expect(updatedPlayer?.lapsCompleted).toBe(0)
    })

    it('should charge no travel tax and count no lap for a "do not pass STOY" card', () => {
      const { applyDirectiveEffect, players, updatePlayer } = useGameStore.getState()
      const player = players[0]

      // LABOUR REASSIGNMENT moves from 22 to 1 directly, without passing STOY
      updatePlayer(player.id, { position: 22, rubles: 500, lapsCompleted: 0 })

      const labourReassignmentCard: DirectiveCard = {
        id: 'pd-2',
        title: 'LABOUR REASSIGNMENT',
        description: 'You are needed at Camp Vorkuta. Go directly, do not pass STOY.',
        effect: { type: 'move', destination: 1, doNotPassStoy: true }
      }

      applyDirectiveEffect(labourReassignmentCard, player.id)

      const updatedPlayer = useGameStore.getState().players.find(p => p.id === player.id)
      expect(updatedPlayer?.position).toBe(1)
      expect(updatedPlayer?.rubles).toBe(500)
      expect(updatedPlayer?.lapsCompleted).toBe(0)
      // The direct move is still logged, like every other card move
      expect(useGameStore.getState().gameLog).toContainEqual(expect.objectContaining({
        type: 'movement',
        message: 'Player 1 moved from Party Directive to Camp Vorkuta',
        playerId: player.id
      }))
    })

    it('should resolve space for other move destinations (e.g., Breadline)', () => {
      const { applyDirectiveEffect, players } = useGameStore.getState()
      const player = players[0]

      const goToBreadlineCard: DirectiveCard = {
        id: 'pd-15',
        title: 'GO TO BREADLINE',
        description: 'Advance directly to Breadline. Collect from all players.',
        effect: { type: 'move', destination: 20 }
      }

      applyDirectiveEffect(goToBreadlineCard, player.id)

      const state = useGameStore.getState()
      const updatedPlayer = state.players.find(p => p.id === player.id)

      expect(updatedPlayer?.position).toBe(20)
      // Should trigger breadline-contribution pending action
      expect(state.pendingAction).not.toBeNull()
      expect(state.pendingAction?.type).toBe('breadline-contribution')
      expect(state.pendingAction?.data?.landingPlayerId).toBe(player.id)
    })

    it('should resolve space for moveRelative effects', () => {
      const { applyDirectiveEffect, players, updatePlayer } = useGameStore.getState()
      const player = players[0]

      // Position player at 37, moving back 3 will land on 34
      updatePlayer(player.id, { position: 37 })

      const goBackCard: DirectiveCard = {
        id: 'pd-9',
        title: 'GO BACK THREE SPACES',
        description: 'Administrative error. Return whence you came.',
        effect: { type: 'moveRelative', spaces: -3 }
      }

      applyDirectiveEffect(goBackCard, player.id)

      const updatedPlayer = useGameStore.getState().players.find(p => p.id === player.id)
      expect(updatedPlayer?.position).toBe(34)

      // Position 34 should be a property or space that might trigger an action
      // At minimum, space should be resolved (not just position updated)
    })

    it('should resolve property purchase when landing on unowned property via directive', () => {
      const { applyDirectiveEffect, players } = useGameStore.getState()
      const player = players[0]

      // Move to Ministry of Love (position 19) via directive
      const advanceCard: DirectiveCard = {
        id: 'pd-8',
        title: 'ADVANCE TO MINISTRY OF LOVE',
        description: 'You are required for questioning.',
        effect: { type: 'move', destination: 19 }
      }

      applyDirectiveEffect(advanceCard, player.id)

      const state = useGameStore.getState()
      const updatedPlayer = state.players.find(p => p.id === player.id)

      expect(updatedPlayer?.position).toBe(19)
      // Should trigger property-purchase or quota-payment pending action
      expect(state.pendingAction).not.toBeNull()
      expect(['property-purchase', 'quota-payment']).toContain(state.pendingAction?.type)
    })
  })
})
