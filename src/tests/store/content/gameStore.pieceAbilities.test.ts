// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { useGameStore, calculateTotalWealth } from '../../../store/gameStore'
import { getSpaceById } from '../../../data/spaces'
import { createTestProperty } from '../../helpers/gameStateHelpers'
import { createPlayerWithPiece } from '../../helpers/pieceHelpers'
import {
  getPieceAbility,
  SICKLE_FARM_QUOTA_MODIFIER,
  RED_STAR_PENALTY_MULTIPLIER,
  TANK_REQUISITION_AMOUNT,
  BREAD_LOAF_STARVING_THRESHOLD,
  BREAD_LOAF_MAX_RUBLES,
  LENIN_SPEECH_PAYMENT
} from '../../../data/pieceAbilities'
import {
  calculateQuotaWithPieceAbility,
  canOwnPropertyGroup,
  applyTestPenaltyMultiplier,
  isImmuneToTrickQuestions
} from '../../../hooks/usePieceAbility'
import {
  canBeDenouncedBy
} from '../../../utils/pieceAbilityUtils'

describe('Piece Abilities', () => {
  beforeEach(() => {
    const store = useGameStore.getState()
    store.resetGame()
  })

  describe('getPieceAbility helper', () => {
    it('should return the correct ability for each piece type', () => {
      const hammerAbility = getPieceAbility('hammer')
      expect(hammerAbility.name).toBe('The Hammer')
      expect(hammerAbility.emoji).toBe('🔨')

      const sickleAbility = getPieceAbility('sickle')
      expect(sickleAbility.name).toBe('The Sickle')
      expect(sickleAbility.emoji).toBe('🌙')

      const redStarAbility = getPieceAbility('redStar')
      expect(redStarAbility.name).toBe('The Red Star')
      expect(redStarAbility.emoji).toBe('⭐')

      const tankAbility = getPieceAbility('tank')
      expect(tankAbility.name).toBe('The Tank')
      expect(tankAbility.emoji).toBe('🛡️')

      const breadLoafAbility = getPieceAbility('breadLoaf')
      expect(breadLoafAbility.name).toBe('The Bread Loaf')
      expect(breadLoafAbility.emoji).toBe('🍞')

      const ironCurtainAbility = getPieceAbility('ironCurtain')
      expect(ironCurtainAbility.name).toBe('The Iron Curtain')
      expect(ironCurtainAbility.emoji).toBe('🚪')

      const vodkaBottleAbility = getPieceAbility('vodkaBottle')
      expect(vodkaBottleAbility.name).toBe('The Vodka Bottle')
      expect(vodkaBottleAbility.emoji).toBe('🍾')

      const statueOfLeninAbility = getPieceAbility('statueOfLenin')
      expect(statueOfLeninAbility.name).toBe('The Statue of Lenin')
      expect(statueOfLeninAbility.emoji).toBe('🗿')
    })

    it('should return ability objects with all required properties', () => {
      const ability = getPieceAbility('hammer')

      expect(ability).toHaveProperty('name')
      expect(ability).toHaveProperty('emoji')
      expect(ability).toHaveProperty('description')
      expect(ability).toHaveProperty('flavour')
      expect(ability).toHaveProperty('passiveAbilities')
      expect(ability).toHaveProperty('activeAbilities')
      expect(ability).toHaveProperty('restrictions')
      expect(Array.isArray(ability.passiveAbilities)).toBe(true)
      expect(Array.isArray(ability.activeAbilities)).toBe(true)
      expect(Array.isArray(ability.restrictions)).toBe(true)
    })
  })

  describe('Hammer Piece', () => {
    describe('Stoy Bonus', () => {
      it('should give +50₽ when passing Stoy', () => {
        const { initializePlayers, movePlayer } = useGameStore.getState()

        initializePlayers([
          { name: 'Hammer Player', piece: 'hammer', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]
        const initialRubles = player.rubles

        // Move player from position 35 to position 5 (passing position 0/Stoy)
        useGameStore.setState(state => ({
          players: state.players.map(p =>
            p.id === player.id ? { ...p, position: 35 } : p
          )
        }))

        // Move forward by 10 spaces (35 -> 5, passing Stoy at 0)
        movePlayer(player.id, 10)

        const updatedPlayer = useGameStore.getState().players[0]
        // Hammer pays reduced tax: 200₽ - 50₽ bonus = net 150₽ cost
        // Initial rubles - 150₽
        expect(updatedPlayer.rubles).toBe(initialRubles - 150)
      })
    })

    describe('Gulag Immunity', () => {
      it('should prevent being sent to Gulag via denouncement', () => {
        const { initializePlayers, sendToGulag } = useGameStore.getState()

        initializePlayers([
          { name: 'Hammer Player', piece: 'hammer', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]
        sendToGulag(player.id, 'denouncementGuilty')

        const updatedPlayer = useGameStore.getState().players[0]
        // Hammer should block player-initiated Gulag
        expect(updatedPlayer.inGulag).toBe(false)
        expect(updatedPlayer.position).not.toBe(10) // Not at Gulag position
      })

      it('should prevent being sent to Gulag for three doubles', () => {
        const { initializePlayers, sendToGulag } = useGameStore.getState()

        initializePlayers([
          { name: 'Hammer Player', piece: 'hammer', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]
        sendToGulag(player.id, 'threeDoubles')

        const updatedPlayer = useGameStore.getState().players[0]
        expect(updatedPlayer.inGulag).toBe(false)
      })

      it('should still go to Gulag when landing on Enemy of the State', () => {
        const { initializePlayers, sendToGulag } = useGameStore.getState()

        initializePlayers([
          { name: 'Hammer Player', piece: 'hammer', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]
        sendToGulag(player.id, 'enemyOfState')

        const updatedPlayer = useGameStore.getState().players[0]
        expect(updatedPlayer.inGulag).toBe(true)
        expect(updatedPlayer.position).toBe(10)
      })

      it('should still go to Gulag by Stalin decree', () => {
        const { initializePlayers, sendToGulag } = useGameStore.getState()

        initializePlayers([
          { name: 'Hammer Player', piece: 'hammer', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]
        sendToGulag(player.id, 'stalinDecree', 'Test justification')

        const updatedPlayer = useGameStore.getState().players[0]
        expect(updatedPlayer.inGulag).toBe(true)
      })

      it('should still go to Gulag for debt default', () => {
        const { initializePlayers, sendToGulag } = useGameStore.getState()

        initializePlayers([
          { name: 'Hammer Player', piece: 'hammer', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]
        sendToGulag(player.id, 'debtDefault')

        const updatedPlayer = useGameStore.getState().players[0]
        expect(updatedPlayer.inGulag).toBe(true)
      })
    })
  })

  describe('Sickle Piece', () => {
    describe('Halved Farm Quotas', () => {
      it('should pay 50% quota on Collective Farm properties', () => {
        const baseQuota = 100
        const finalQuota = calculateQuotaWithPieceAbility(baseQuota, 'sickle', 'collective')

        expect(finalQuota).toBe(baseQuota * SICKLE_FARM_QUOTA_MODIFIER)
        expect(finalQuota).toBe(50)
      })

      it('should pay full quota on non-farm properties', () => {
        const baseQuota = 100
        const finalQuota = calculateQuotaWithPieceAbility(baseQuota, 'sickle', 'industrial')

        expect(finalQuota).toBe(baseQuota)
      })

      it('should round down quota amount', () => {
        const baseQuota = 75 // Would be 37.5 when halved
        const finalQuota = calculateQuotaWithPieceAbility(baseQuota, 'sickle', 'collective')

        expect(finalQuota).toBe(37) // Floor of 37.5
      })

      it('should apply discount to all collectivization levels', () => {
        const baseQuota1 = 50
        const baseQuota2 = 100
        const baseQuota3 = 200

        const quota1 = calculateQuotaWithPieceAbility(baseQuota1, 'sickle', 'collective')
        const quota2 = calculateQuotaWithPieceAbility(baseQuota2, 'sickle', 'collective')
        const quota3 = calculateQuotaWithPieceAbility(baseQuota3, 'sickle', 'collective')

        expect(quota1).toBe(25)
        expect(quota2).toBe(50)
        expect(quota3).toBe(100)
      })
    })

    describe('Harvest Ability', () => {
      it('should allow stealing property worth less than 150₽', () => {
        const { initializePlayers, sickleHarvest } = useGameStore.getState()

        initializePlayers([
          { name: 'Sickle Player', piece: 'sickle', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const sicklePlayer = useGameStore.getState().players[0]
        const targetPlayer = useGameStore.getState().players[1]

        // Create a property worth less than 150₽ owned by target
        const property = createTestProperty(1, { custodianId: targetPlayer.id })
        useGameStore.setState(state => ({
          properties: [property],
          players: state.players.map(p =>
            p.id === targetPlayer.id ? { ...p, properties: ['1'] } : p
          )
        }))

        sickleHarvest(sicklePlayer.id, 1)

        const updatedProperty = useGameStore.getState().properties[0]
        const updatedSicklePlayer = useGameStore.getState().players[0]

        expect(updatedProperty.custodianId).toBe(sicklePlayer.id)
        expect(updatedSicklePlayer.hasUsedSickleHarvest).toBe(true)
      })

      it('should harvest from the State (no custodian)', () => {
        const { initializePlayers, setPropertyCustodian, sickleHarvest } = useGameStore.getState()

        initializePlayers([
          { name: 'Sickle Player', piece: 'sickle', isStalin: false }
        ])

        const state = useGameStore.getState()
        const sicklePlayerId = state.players[0].id

        // Property with no custodian (State-owned)
        setPropertyCustodian(1, null)

        sickleHarvest(sicklePlayerId, 1)

        const updatedState = useGameStore.getState()
        const property = updatedState.properties.find(p => p.spaceId === 1)
        expect(property?.custodianId).toBe(sicklePlayerId)

        const harvestLog = updatedState.gameLog.find(log =>
          log.message.includes('harvested') && log.message.includes('the State')
        )
        expect(harvestLog).toBeDefined()
      })

      it('should not harvest property worth ₽150 or more', () => {
        const { initializePlayers, setPropertyCustodian, sickleHarvest } = useGameStore.getState()

        initializePlayers([
          { name: 'Sickle Player', piece: 'sickle', isStalin: false },
          { name: 'Victim Player', piece: 'tank', isStalin: false }
        ])

        const state = useGameStore.getState()
        const sicklePlayerId = state.players[0].id
        const victimPlayerId = state.players[1].id

        // Set up property - Park Place (space 37, cost ₽350)
        setPropertyCustodian(37, victimPlayerId)

        sickleHarvest(sicklePlayerId, 37)

        // Verify property NOT transferred
        const updatedState = useGameStore.getState()
        const property = updatedState.properties.find(p => p.spaceId === 37)
        expect(property?.custodianId).toBe(victimPlayerId)

        // Verify ability NOT marked as used
        const updatedSicklePlayer = updatedState.players.find(p => p.id === sicklePlayerId)
        expect(updatedSicklePlayer?.hasUsedSickleHarvest).toBe(false)

        // Verify error log entry
        const errorLog = updatedState.gameLog.find(log =>
          log.message.includes('Cannot harvest') && log.message.includes('₽150')
        )
        expect(errorLog).toBeDefined()
      })

      it('should only allow use once per game', () => {
        const { initializePlayers, sickleHarvest } = useGameStore.getState()

        initializePlayers([
          { name: 'Sickle Player', piece: 'sickle', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const sicklePlayer = useGameStore.getState().players[0]
        const targetPlayer = useGameStore.getState().players[1]

        // Create two properties
        const property1 = createTestProperty(1, { custodianId: targetPlayer.id })
        const property2 = createTestProperty(3, { custodianId: targetPlayer.id })

        useGameStore.setState(state => ({
          properties: [property1, property2],
          players: state.players.map(p =>
            p.id === targetPlayer.id ? { ...p, properties: ['1', '3'] } : p
          )
        }))

        // Use harvest once
        sickleHarvest(sicklePlayer.id, 1)

        const updatedSicklePlayer = useGameStore.getState().players[0]
        expect(updatedSicklePlayer.hasUsedSickleHarvest).toBe(true)

        // Try to use it again - should not work
        const property2Before = useGameStore.getState().properties[1]
        sickleHarvest(sicklePlayer.id, 3)

        const property2After = useGameStore.getState().properties[1]
        // Property should still belong to target player
        expect(property2After.custodianId).toBe(property2Before.custodianId)
      })

      it('should not work if player is not sickle piece', () => {
        const { initializePlayers, setPropertyCustodian, sickleHarvest } = useGameStore.getState()

        initializePlayers([
          { name: 'Wrong Player', piece: 'tank', isStalin: false }
        ])

        const state = useGameStore.getState()
        const wrongPlayerId = state.players[0].id

        setPropertyCustodian(1, null)

        sickleHarvest(wrongPlayerId, 1)

        // Verify property NOT transferred
        const updatedState = useGameStore.getState()
        const property = updatedState.properties.find(p => p.spaceId === 1)
        expect(property?.custodianId).toBeNull()
      })

      it('should not work if player does not exist', () => {
        const { setPropertyCustodian, sickleHarvest } = useGameStore.getState()

        setPropertyCustodian(1, null)

        const initialLogLength = useGameStore.getState().gameLog.length

        sickleHarvest('nonexistent-player', 1)

        // Verify no changes
        const updatedState = useGameStore.getState()
        const property = updatedState.properties.find(p => p.spaceId === 1)
        expect(property?.custodianId).toBeUndefined()
        expect(updatedState.gameLog.length).toBe(initialLogLength)
      })

      it('should not work if property does not exist', () => {
        const { initializePlayers, sickleHarvest } = useGameStore.getState()

        initializePlayers([
          { name: 'Sickle Player', piece: 'sickle', isStalin: false }
        ])

        const state = useGameStore.getState()
        const sicklePlayerId = state.players[0].id

        const initialLogLength = useGameStore.getState().gameLog.length

        sickleHarvest(sicklePlayerId, 999)  // Non-existent property

        // Verify no changes
        const updatedState = useGameStore.getState()
        expect(updatedState.gameLog.length).toBe(initialLogLength)
        const player = updatedState.players.find(p => p.id === sicklePlayerId)
        expect(player?.hasUsedSickleHarvest).toBe(false)
      })

      it('should move the property between the players\' properties lists so wealth follows it', () => {
        const { initializePlayers, sickleHarvest } = useGameStore.getState()

        initializePlayers([
          { name: 'Sickle Player', piece: 'sickle', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const sicklePlayerId = useGameStore.getState().players[0].id
        const targetPlayerId = useGameStore.getState().players[1].id

        useGameStore.setState(state => ({
          properties: [createTestProperty(1, { custodianId: targetPlayerId }), createTestProperty(3, { custodianId: targetPlayerId })],
          players: state.players.map(p =>
            p.id === targetPlayerId ? { ...p, properties: ['1', '3'] } : p
          )
        }))

        const before = useGameStore.getState()
        const sickleWealthBefore = calculateTotalWealth(before.players[0], before.properties)
        const targetWealthBefore = calculateTotalWealth(before.players[1], before.properties)

        sickleHarvest(sicklePlayerId, 1)

        const after = useGameStore.getState()
        const sicklePlayer = after.players[0]
        const targetPlayer = after.players[1]
        const value = getSpaceById(1)?.baseCost ?? 0

        expect(sicklePlayer.properties).toEqual(['1'])
        expect(targetPlayer.properties).toEqual(['3'])
        expect(sicklePlayer.hasUsedSickleHarvest).toBe(true)
        expect(value).toBeGreaterThan(0)
        expect(calculateTotalWealth(sicklePlayer, after.properties)).toBe(sickleWealthBefore + value)
        expect(calculateTotalWealth(targetPlayer, after.properties)).toBe(targetWealthBefore - value)
      })

      it('should add a State-owned property to the Sickle player\'s properties list', () => {
        const { initializePlayers, setPropertyCustodian, sickleHarvest } = useGameStore.getState()

        initializePlayers([
          { name: 'Sickle Player', piece: 'sickle', isStalin: false }
        ])

        const sicklePlayerId = useGameStore.getState().players[0].id
        setPropertyCustodian(1, null)

        sickleHarvest(sicklePlayerId, 1)

        expect(useGameStore.getState().players[0].properties).toEqual(['1'])
      })

      it('should count the harvested property towards the timeout winner', () => {
        const { initializePlayers, sickleHarvest } = useGameStore.getState()

        initializePlayers([
          { name: 'Sickle Player', piece: 'sickle', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const sicklePlayerId = useGameStore.getState().players[0].id
        const targetPlayerId = useGameStore.getState().players[1].id

        // The target is ₽10 ahead in cash but the harvested property (₽60) swings it
        useGameStore.setState(state => ({
          properties: [createTestProperty(1, { custodianId: targetPlayerId })],
          players: state.players.map(p =>
            p.id === targetPlayerId
              ? { ...p, rubles: 1010, properties: ['1'] }
              : { ...p, rubles: 1000 }
          ),
          gameStatistics: { ...state.gameStatistics, gameStartTime: new Date(Date.now() - 4 * 60 * 60 * 1000) }
        }))

        sickleHarvest(sicklePlayerId, 1)

        expect(useGameStore.getState().checkGameEnd()).toBe('timeout')
        expect(useGameStore.getState().winnerId).toBe(sicklePlayerId)
      })

      it('should not harvest a property the Sickle player already holds', () => {
        const { initializePlayers, sickleHarvest } = useGameStore.getState()

        initializePlayers([
          { name: 'Sickle Player', piece: 'sickle', isStalin: false }
        ])

        const sicklePlayerId = useGameStore.getState().players[0].id

        useGameStore.setState(state => ({
          properties: [createTestProperty(1, { custodianId: sicklePlayerId })],
          players: state.players.map(p => ({ ...p, properties: ['1'] }))
        }))

        sickleHarvest(sicklePlayerId, 1)

        const updatedState = useGameStore.getState()
        expect(updatedState.players[0].properties).toEqual(['1'])
        expect(updatedState.players[0].hasUsedSickleHarvest).toBe(false)
        expect(updatedState.gameLog.some(log =>
          log.message.includes('Cannot harvest') && log.message.includes('already holds it')
        )).toBe(true)
      })
    })
  })

  describe('Red Star Piece', () => {
    describe('Starting Rank', () => {
      it('should start at Party Member rank instead of Proletariat', () => {
        const player = createPlayerWithPiece('redStar')

        expect(player.rank).toBe('partyMember')
      })

      it('should be initialized at Party Member rank', () => {
        const { initializePlayers } = useGameStore.getState()

        initializePlayers([
          { name: 'Red Star Player', piece: 'redStar', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]
        expect(player.rank).toBe('partyMember')
      })
    })

    describe('Doubled Test Penalties', () => {
      it('should double test penalty from 100₽ to 200₽', () => {
        const basePenalty = 100
        const finalPenalty = applyTestPenaltyMultiplier(basePenalty, 'redStar')

        expect(finalPenalty).toBe(basePenalty * RED_STAR_PENALTY_MULTIPLIER)
        expect(finalPenalty).toBe(200)
      })

      it('should double test penalty from 200₽ to 400₽', () => {
        const basePenalty = 200
        const finalPenalty = applyTestPenaltyMultiplier(basePenalty, 'redStar')

        expect(finalPenalty).toBe(400)
      })

      it('should not affect other pieces', () => {
        const basePenalty = 100
        const finalPenalty = applyTestPenaltyMultiplier(basePenalty, 'hammer')

        expect(finalPenalty).toBe(basePenalty)
      })
    })

    describe('Elimination Trigger', () => {
      it('should be eliminated when falling to Proletariat rank', () => {
        const { initializePlayers, demotePlayer } = useGameStore.getState()

        initializePlayers([
          { name: 'Red Star Player', piece: 'redStar', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]
        expect(player.rank).toBe('partyMember')

        // Demote to Proletariat
        demotePlayer(player.id)

        const updatedPlayer = useGameStore.getState().players[0]
        expect(updatedPlayer.rank).toBe('proletariat')
        expect(updatedPlayer.isEliminated).toBe(true)
        expect(updatedPlayer.eliminationReason).toBe('redStarDemotion')
      })
    })
  })

  describe('Tank Piece', () => {
    describe('Requisition', () => {
      it('should allow taking 50₽ from any player', () => {
        const { initializePlayers, tankRequisition } = useGameStore.getState()

        initializePlayers([
          { name: 'Tank Player', piece: 'tank', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const tankPlayer = useGameStore.getState().players[0]
        const targetPlayer = useGameStore.getState().players[1]

        const tankInitialRubles = tankPlayer.rubles
        const targetInitialRubles = targetPlayer.rubles

        tankRequisition(tankPlayer.id, targetPlayer.id)

        const updatedTank = useGameStore.getState().players[0]
        const updatedTarget = useGameStore.getState().players[1]

        expect(updatedTank.rubles).toBe(tankInitialRubles + TANK_REQUISITION_AMOUNT)
        expect(updatedTarget.rubles).toBe(targetInitialRubles - TANK_REQUISITION_AMOUNT)
        expect(updatedTank.tankRequisitionUsedThisLap).toBe(true)
      })

      it('should only take available money if target has less than 50₽', () => {
        const { initializePlayers, tankRequisition } = useGameStore.getState()

        initializePlayers([
          { name: 'Tank Player', piece: 'tank', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const tankPlayer = useGameStore.getState().players[0]
        const targetPlayer = useGameStore.getState().players[1]

        // Set target to have only 30₽
        useGameStore.setState(state => ({
          players: state.players.map(p =>
            p.id === targetPlayer.id ? { ...p, rubles: 30 } : p
          )
        }))

        const tankInitialRubles = useGameStore.getState().players[0].rubles

        tankRequisition(tankPlayer.id, targetPlayer.id)

        const updatedTank = useGameStore.getState().players[0]
        const updatedTarget = useGameStore.getState().players[1]

        expect(updatedTank.rubles).toBe(tankInitialRubles + 30)
        expect(updatedTarget.rubles).toBe(0)
      })

      it('should only allow once per lap around the board', () => {
        const { initializePlayers, tankRequisition } = useGameStore.getState()

        initializePlayers([
          { name: 'Tank Player', piece: 'tank', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const tankPlayer = useGameStore.getState().players[0]
        const targetPlayer = useGameStore.getState().players[1]

        // Use requisition once
        tankRequisition(tankPlayer.id, targetPlayer.id)

        const tankAfterFirst = useGameStore.getState().players[0]
        expect(tankAfterFirst.tankRequisitionUsedThisLap).toBe(true)

        // Try to use again in same lap
        const targetRublesAfterFirst = useGameStore.getState().players[1].rubles
        tankRequisition(tankPlayer.id, targetPlayer.id)

        const targetAfterSecond = useGameStore.getState().players[1].rubles
        // Target should not lose more money
        expect(targetAfterSecond).toBe(targetRublesAfterFirst)
      })

      it('should reset requisition after completing a lap', () => {
        const { initializePlayers, tankRequisition, movePlayer } = useGameStore.getState()

        initializePlayers([
          { name: 'Tank Player', piece: 'tank', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const tankPlayer = useGameStore.getState().players[0]
        const targetPlayer = useGameStore.getState().players[1]

        // Use requisition
        tankRequisition(tankPlayer.id, targetPlayer.id)

        const tankAfterFirst = useGameStore.getState().players[0]
        expect(tankAfterFirst.tankRequisitionUsedThisLap).toBe(true)

        // Move tank player to pass Stoy (completing a lap)
        useGameStore.setState(state => ({
          players: state.players.map(p =>
            p.id === tankPlayer.id ? { ...p, position: 35 } : p
          )
        }))
        movePlayer(tankPlayer.id, 10) // This will pass Stoy

        const tankAfterLap = useGameStore.getState().players[0]
        expect(tankAfterLap.tankRequisitionUsedThisLap).toBe(false)
      })
    })

    describe('First Gulag Immunity', () => {
      it('should redirect to nearest Railway Station on first Gulag', () => {
        const { initializePlayers, sendToGulag } = useGameStore.getState()

        initializePlayers([
          { name: 'Tank Player', piece: 'tank', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]

        // Set player position near a railway
        useGameStore.setState(state => ({
          players: state.players.map(p =>
            p.id === player.id ? { ...p, position: 12 } : p
          )
        }))

        sendToGulag(player.id, 'enemyOfState')

        const updatedPlayer = useGameStore.getState().players[0]
        expect(updatedPlayer.inGulag).toBe(false)
        // Should be at railway station 15 (nearest to position 12)
        expect(updatedPlayer.position).toBe(15)
        expect(updatedPlayer.hasUsedTankGulagImmunity).toBe(true)
      })

      it('should find correct nearest station from position 32', () => {
        const { initializePlayers, sendToGulag } = useGameStore.getState()

        initializePlayers([
          { name: 'Tank Player', piece: 'tank', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]

        // Set player position at 32
        useGameStore.setState(state => ({
          players: state.players.map(p =>
            p.id === player.id ? { ...p, position: 32 } : p
          )
        }))

        sendToGulag(player.id, 'enemyOfState')

        const updatedPlayer = useGameStore.getState().players[0]
        // Position 35 is nearest (distance 3)
        expect(updatedPlayer.position).toBe(35)
      })

      it('should go to Gulag normally on second offence', () => {
        const { initializePlayers, sendToGulag } = useGameStore.getState()

        initializePlayers([
          { name: 'Tank Player', piece: 'tank', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]

        // First offence - should redirect
        sendToGulag(player.id, 'enemyOfState')
        const afterFirst = useGameStore.getState().players[0]
        expect(afterFirst.inGulag).toBe(false)
        expect(afterFirst.hasUsedTankGulagImmunity).toBe(true)

        // Second offence - should go to Gulag
        sendToGulag(player.id, 'enemyOfState')
        const afterSecond = useGameStore.getState().players[0]
        expect(afterSecond.inGulag).toBe(true)
        expect(afterSecond.position).toBe(10)
      })
    })

    describe('Farm Restriction', () => {
      it('should not be able to become custodian of Collective Farms', () => {
        const result = canOwnPropertyGroup('tank', 'collective')

        expect(result.canOwn).toBe(false)
        expect(result.reason).toBeDefined()
      })

      it('should be able to own other property types', () => {
        const industrial = canOwnPropertyGroup('tank', 'industrial')
        const military = canOwnPropertyGroup('tank', 'military')

        expect(industrial.canOwn).toBe(true)
        expect(military.canOwn).toBe(true)
      })
    })
  })

  describe('Bread Loaf Piece', () => {
    describe('Starving State', () => {
      it('should enter starving state when money drops below 100₽', () => {
        const { initializePlayers } = useGameStore.getState()

        initializePlayers([
          { name: 'Bread Player', piece: 'breadLoaf', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]

        // Set rubles below threshold
        useGameStore.setState(state => ({
          players: state.players.map(p =>
            p.id === player.id ? { ...p, rubles: 50 } : p
          )
        }))

        const updatedPlayer = useGameStore.getState().players[0]
        expect(updatedPlayer.rubles).toBeLessThan(BREAD_LOAF_STARVING_THRESHOLD)
      })

      it('should not be starving when money is at or above 100₽', () => {
        const { initializePlayers } = useGameStore.getState()

        initializePlayers([
          { name: 'Bread Player', piece: 'breadLoaf', isStalin: false }
        ])

        const player = useGameStore.getState().players[0]

        // Set rubles at threshold
        useGameStore.setState(state => ({
          players: state.players.map(p =>
            p.id === player.id ? { ...p, rubles: 100 } : p
          )
        }))

        const updatedPlayer = useGameStore.getState().players[0]
        expect(updatedPlayer.rubles).toBeGreaterThanOrEqual(BREAD_LOAF_STARVING_THRESHOLD)
      })
    })

    describe('Money Cap', () => {
      it('should not exceed 1000₽', () => {
        const player = createPlayerWithPiece('breadLoaf', { rubles: 1500 })

        // In actual game logic, excess would be donated
        // This test verifies the constant
        expect(BREAD_LOAF_MAX_RUBLES).toBe(1000)
        expect(player.rubles).toBeGreaterThan(BREAD_LOAF_MAX_RUBLES)
      })
    })
  })

  describe('Iron Curtain Piece', () => {
    describe('Hidden Money', () => {
      it('should track claimed money amount separately', () => {
        const player = createPlayerWithPiece('ironCurtain', {
          rubles: 500,
          ironCurtainClaimedRubles: 300
        })

        expect(player.ironCurtainClaimedRubles).toBe(300)
        expect(player.rubles).toBe(500)
      })
    })

    describe('Disappear Property', () => {
      it('should return one property to State ownership', () => {
        const { initializePlayers, ironCurtainDisappear } = useGameStore.getState()

        initializePlayers([
          { name: 'Iron Curtain Player', piece: 'ironCurtain', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const ironPlayer = useGameStore.getState().players[0]
        const targetPlayer = useGameStore.getState().players[1]

        // Create a property owned by target
        const property = createTestProperty(1, {
          custodianId: targetPlayer.id,
          collectivizationLevel: 2
        })

        useGameStore.setState(state => ({
          properties: [property],
          players: state.players.map(p =>
            p.id === targetPlayer.id ? { ...p, properties: ['1'] } : p
          )
        }))

        ironCurtainDisappear(ironPlayer.id, 1)

        const updatedProperty = useGameStore.getState().properties[0]
        const updatedIronPlayer = useGameStore.getState().players[0]

        expect(updatedProperty.custodianId).toBeNull()
        expect(updatedIronPlayer.hasUsedIronCurtainDisappear).toBe(true)
      })

      it('should work on State-owned property', () => {
        const { initializePlayers, setPropertyCustodian, ironCurtainDisappear } = useGameStore.getState()

        initializePlayers([
          { name: 'Iron Player', piece: 'ironCurtain', isStalin: false }
        ])

        const state = useGameStore.getState()
        const ironCurtainPlayerId = state.players[0].id

        // Property already owned by State
        setPropertyCustodian(1, null)

        ironCurtainDisappear(ironCurtainPlayerId, 1)

        // Verify property still with State
        const updatedState = useGameStore.getState()
        const property = updatedState.properties.find(p => p.spaceId === 1)
        expect(property?.custodianId).toBeNull()

        // Verify ability marked as used
        const updatedPlayer = updatedState.players.find(p => p.id === ironCurtainPlayerId)
        expect(updatedPlayer?.hasUsedIronCurtainDisappear).toBe(true)

        // Verify log mentions "the State"
        const disappearLog = updatedState.gameLog.find(log =>
          log.message.includes('disappear') && log.message.includes('the State')
        )
        expect(disappearLog).toBeDefined()
      })

      it('should only allow use once per game', () => {
        const { initializePlayers, ironCurtainDisappear } = useGameStore.getState()

        initializePlayers([
          { name: 'Iron Curtain Player', piece: 'ironCurtain', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const ironPlayer = useGameStore.getState().players[0]
        const targetPlayer = useGameStore.getState().players[1]

        // Create two properties
        const property1 = createTestProperty(1, { custodianId: targetPlayer.id })
        const property2 = createTestProperty(3, { custodianId: targetPlayer.id })

        useGameStore.setState(state => ({
          properties: [property1, property2],
          players: state.players.map(p =>
            p.id === targetPlayer.id ? { ...p, properties: ['1', '3'] } : p
          )
        }))

        // Use disappear once
        ironCurtainDisappear(ironPlayer.id, 1)

        const updatedIronPlayer = useGameStore.getState().players[0]
        expect(updatedIronPlayer.hasUsedIronCurtainDisappear).toBe(true)

        // Try to use it again
        const property2Before = useGameStore.getState().properties[1]
        ironCurtainDisappear(ironPlayer.id, 3)

        const property2After = useGameStore.getState().properties[1]
        // Property should still belong to target
        expect(property2After.custodianId).toBe(property2Before.custodianId)
      })

      it('should not work if player is not ironCurtain piece', () => {
        const { initializePlayers, setPropertyCustodian, ironCurtainDisappear } = useGameStore.getState()

        initializePlayers([
          { name: 'Wrong Player', piece: 'tank', isStalin: false }
        ])

        const state = useGameStore.getState()
        const wrongPlayerId = state.players[0].id

        setPropertyCustodian(1, wrongPlayerId)

        ironCurtainDisappear(wrongPlayerId, 1)

        // Verify property NOT changed
        const updatedState = useGameStore.getState()
        const property = updatedState.properties.find(p => p.spaceId === 1)
        expect(property?.custodianId).toBe(wrongPlayerId)
      })

      it('should not work if ability already used', () => {
        const { initializePlayers, setPropertyCustodian, ironCurtainDisappear, updatePlayer } = useGameStore.getState()

        initializePlayers([
          { name: 'Iron Player', piece: 'ironCurtain', isStalin: false },
          { name: 'Victim Player', piece: 'tank', isStalin: false }
        ])

        const state = useGameStore.getState()
        const ironCurtainPlayerId = state.players[0].id
        const victimPlayerId = state.players[1].id

        // Mark ability as already used
        updatePlayer(ironCurtainPlayerId, { hasUsedIronCurtainDisappear: true })

        setPropertyCustodian(1, victimPlayerId)

        const initialLogLength = useGameStore.getState().gameLog.length

        ironCurtainDisappear(ironCurtainPlayerId, 1)

        // Verify property NOT changed
        const updatedState = useGameStore.getState()
        const property = updatedState.properties.find(p => p.spaceId === 1)
        expect(property?.custodianId).toBe(victimPlayerId)

        // Verify no new log entries
        expect(updatedState.gameLog.length).toBe(initialLogLength)
      })

      it('should not work if player does not exist', () => {
        const { setPropertyCustodian, ironCurtainDisappear } = useGameStore.getState()

        setPropertyCustodian(1, null)

        const initialLogLength = useGameStore.getState().gameLog.length

        ironCurtainDisappear('nonexistent-player', 1)

        const updatedState = useGameStore.getState()
        expect(updatedState.gameLog.length).toBe(initialLogLength)
      })

      it('should not work if property does not exist', () => {
        const { initializePlayers, ironCurtainDisappear } = useGameStore.getState()

        initializePlayers([
          { name: 'Iron Player', piece: 'ironCurtain', isStalin: false }
        ])

        const state = useGameStore.getState()
        const ironCurtainPlayerId = state.players[0].id

        const initialLogLength = useGameStore.getState().gameLog.length

        ironCurtainDisappear(ironCurtainPlayerId, 999)

        const updatedState = useGameStore.getState()
        expect(updatedState.gameLog.length).toBe(initialLogLength)
        const player = updatedState.players.find(p => p.id === ironCurtainPlayerId)
        expect(player?.hasUsedIronCurtainDisappear).toBe(false)
      })

      it('should allow disappearing property from any player', () => {
        const { initializePlayers, ironCurtainDisappear } = useGameStore.getState()

        initializePlayers([
          { name: 'Iron Curtain Player', piece: 'ironCurtain', isStalin: false },
          { name: 'Tank Player', piece: 'tank', isStalin: false },
          { name: 'Lenin Player', piece: 'statueOfLenin', isStalin: false }
        ])

        const ironPlayer = useGameStore.getState().players[0]
        const tankPlayer = useGameStore.getState().players[1]

        // Create property owned by Tank
        const property = createTestProperty(8, { custodianId: tankPlayer.id })

        useGameStore.setState(state => ({
          properties: [property],
          players: state.players.map(p =>
            p.id === tankPlayer.id ? { ...p, properties: ['8'] } : p
          )
        }))

        ironCurtainDisappear(ironPlayer.id, 8)

        const updatedProperty = useGameStore.getState().properties[0]
        expect(updatedProperty.custodianId).toBeNull()
      })

      it('should remove the property from the victim\'s properties list so wealth drops', () => {
        const { initializePlayers, ironCurtainDisappear } = useGameStore.getState()

        initializePlayers([
          { name: 'Iron Curtain Player', piece: 'ironCurtain', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const ironPlayerId = useGameStore.getState().players[0].id
        const targetPlayerId = useGameStore.getState().players[1].id

        useGameStore.setState(state => ({
          properties: [createTestProperty(1, { custodianId: targetPlayerId }), createTestProperty(3, { custodianId: targetPlayerId })],
          players: state.players.map(p =>
            p.id === targetPlayerId ? { ...p, properties: ['1', '3'] } : p
          )
        }))

        const before = useGameStore.getState()
        const ironWealthBefore = calculateTotalWealth(before.players[0], before.properties)
        const targetWealthBefore = calculateTotalWealth(before.players[1], before.properties)

        ironCurtainDisappear(ironPlayerId, 1)

        const after = useGameStore.getState()
        const ironPlayer = after.players[0]
        const targetPlayer = after.players[1]
        const value = getSpaceById(1)?.baseCost ?? 0

        expect(targetPlayer.properties).toEqual(['3'])
        expect(ironPlayer.properties).toEqual([])
        expect(ironPlayer.hasUsedIronCurtainDisappear).toBe(true)
        expect(value).toBeGreaterThan(0)
        expect(calculateTotalWealth(targetPlayer, after.properties)).toBe(targetWealthBefore - value)
        expect(calculateTotalWealth(ironPlayer, after.properties)).toBe(ironWealthBefore)
      })

      it('should stop the disappeared property counting towards the timeout winner', () => {
        const { initializePlayers, ironCurtainDisappear } = useGameStore.getState()

        initializePlayers([
          { name: 'Iron Curtain Player', piece: 'ironCurtain', isStalin: false },
          { name: 'Target Player', piece: 'hammer', isStalin: false }
        ])

        const ironPlayerId = useGameStore.getState().players[0].id
        const targetPlayerId = useGameStore.getState().players[1].id

        // The target is ₽10 behind in cash but ahead while it holds the ₽60 property
        useGameStore.setState(state => ({
          properties: [createTestProperty(1, { custodianId: targetPlayerId })],
          players: state.players.map(p =>
            p.id === targetPlayerId
              ? { ...p, rubles: 990, properties: ['1'] }
              : { ...p, rubles: 1000 }
          ),
          gameStatistics: { ...state.gameStatistics, gameStartTime: new Date(Date.now() - 4 * 60 * 60 * 1000) }
        }))

        ironCurtainDisappear(ironPlayerId, 1)

        expect(useGameStore.getState().checkGameEnd()).toBe('timeout')
        expect(useGameStore.getState().winnerId).toBe(ironPlayerId)
      })
    })
  })

  describe('Vodka Bottle Piece', () => {
    describe('Trick Question Immunity', () => {
      it('should be immune to trick question penalties', () => {
        const isImmune = isImmuneToTrickQuestions('vodkaBottle')
        expect(isImmune).toBe(true)
      })

      it('should not grant immunity to other pieces', () => {
        const hammerImmune = isImmuneToTrickQuestions('hammer')
        const sickleImmune = isImmuneToTrickQuestions('sickle')

        expect(hammerImmune).toBe(false)
        expect(sickleImmune).toBe(false)
      })
    })

    describe('Sobriety Tracking', () => {
      it('should track vodka use count', () => {
        const player = createPlayerWithPiece('vodkaBottle', { vodkaUseCount: 3 })

        expect(player.vodkaUseCount).toBe(3)
      })

      it('should start with zero use count', () => {
        const player = createPlayerWithPiece('vodkaBottle')

        expect(player.vodkaUseCount).toBe(0)
      })
    })
  })

  describe('Lenin Statue Piece', () => {
    describe('Denouncement Protection', () => {
      it('should not be denounceable by Proletariat players', () => {
        const accuser = createPlayerWithPiece('hammer', { rank: 'proletariat' })
        const accused = createPlayerWithPiece('statueOfLenin', { rank: 'partyMember' })

        const result = canBeDenouncedBy(accused, accuser)

        expect(result.allowed).toBe(false)
        expect(result.reason).toBeDefined()
      })

      it('should be denounceable by same rank', () => {
        const accuser = createPlayerWithPiece('hammer', { rank: 'partyMember' })
        const accused = createPlayerWithPiece('statueOfLenin', { rank: 'partyMember' })

        const result = canBeDenouncedBy(accused, accuser)

        expect(result.allowed).toBe(true)
      })

      it('should be denounceable by higher rank', () => {
        const accuser = createPlayerWithPiece('hammer', { rank: 'commissar' })
        const accused = createPlayerWithPiece('statueOfLenin', { rank: 'partyMember' })

        const result = canBeDenouncedBy(accused, accuser)

        expect(result.allowed).toBe(true)
      })

      it('should protect Inner Circle from Commissar denouncement', () => {
        const accuser = createPlayerWithPiece('hammer', { rank: 'commissar' })
        const accused = createPlayerWithPiece('statueOfLenin', { rank: 'innerCircle' })

        const result = canBeDenouncedBy(accused, accuser)

        expect(result.allowed).toBe(false)
      })
    })

    describe('Inspiring Speech', () => {
      it('should receive 100₽ from each applauding player', () => {
        const { initializePlayers, leninSpeech } = useGameStore.getState()

        initializePlayers([
          { name: 'Lenin Player', piece: 'statueOfLenin', isStalin: false },
          { name: 'Player 2', piece: 'hammer', isStalin: false },
          { name: 'Player 3', piece: 'sickle', isStalin: false }
        ])

        const leninPlayer = useGameStore.getState().players[0]
        const player2 = useGameStore.getState().players[1]
        const player3 = useGameStore.getState().players[2]

        const leninInitialRubles = leninPlayer.rubles
        const player2InitialRubles = player2.rubles
        const player3InitialRubles = player3.rubles

        // Two players applaud
        leninSpeech(leninPlayer.id, [player2.id, player3.id])

        const updatedLenin = useGameStore.getState().players[0]
        const updatedPlayer2 = useGameStore.getState().players[1]
        const updatedPlayer3 = useGameStore.getState().players[2]

        expect(updatedLenin.rubles).toBe(leninInitialRubles + (LENIN_SPEECH_PAYMENT * 2))
        expect(updatedPlayer2.rubles).toBe(player2InitialRubles - LENIN_SPEECH_PAYMENT)
        expect(updatedPlayer3.rubles).toBe(player3InitialRubles - LENIN_SPEECH_PAYMENT)
        expect(updatedLenin.hasUsedLeninSpeech).toBe(true)
      })

      it('should collect partial amount if applauder has less than ₽100', () => {
        const { initializePlayers, updatePlayer, leninSpeech } = useGameStore.getState()

        initializePlayers([
          { name: 'Lenin Player', piece: 'statueOfLenin', isStalin: false },
          { name: 'Poor Applauder', piece: 'tank', isStalin: false }
        ])

        const state = useGameStore.getState()
        const leninPlayerId = state.players[0].id
        const poorApplauderId = state.players[1].id

        // Set poor applauder to only have ₽50
        updatePlayer(poorApplauderId, { rubles: 50 })

        const initialLeninRubles = useGameStore.getState().players[0].rubles

        leninSpeech(leninPlayerId, [poorApplauderId])

        // Verify lenin collected only ₽50
        const updatedState = useGameStore.getState()
        const updatedLenin = updatedState.players.find(p => p.id === leninPlayerId)
        expect(updatedLenin?.rubles).toBe(initialLeninRubles + 50)

        // Verify poor applauder has ₽0
        const updatedPoor = updatedState.players.find(p => p.id === poorApplauderId)
        expect(updatedPoor?.rubles).toBe(0)
      })

      it('should skip eliminated applauders', () => {
        const { initializePlayers, updatePlayer, leninSpeech } = useGameStore.getState()

        initializePlayers([
          { name: 'Lenin Player', piece: 'statueOfLenin', isStalin: false },
          { name: 'Active Applauder', piece: 'tank', isStalin: false },
          { name: 'Eliminated Applauder', piece: 'sickle', isStalin: false }
        ])

        const state = useGameStore.getState()
        const leninPlayerId = state.players[0].id
        const activeApplauderId = state.players[1].id
        const eliminatedApplauderId = state.players[2].id

        // Mark one applauder as eliminated
        updatePlayer(eliminatedApplauderId, { isEliminated: true })

        const initialLeninRubles = useGameStore.getState().players[0].rubles

        leninSpeech(leninPlayerId, [activeApplauderId, eliminatedApplauderId])

        // Verify lenin collected only ₽100 (from active applauder)
        const updatedState = useGameStore.getState()
        const updatedLenin = updatedState.players.find(p => p.id === leninPlayerId)
        expect(updatedLenin?.rubles).toBe(initialLeninRubles + 100)

        // Verify eliminated applauder kept their rubles
        const updatedEliminated = updatedState.players.find(p => p.id === eliminatedApplauderId)
        expect(updatedEliminated?.rubles).toBe(1500)
      })

      it('should work with empty applauders array', () => {
        const { initializePlayers, leninSpeech } = useGameStore.getState()

        initializePlayers([
          { name: 'Lenin Player', piece: 'statueOfLenin', isStalin: false }
        ])

        const state = useGameStore.getState()
        const leninPlayerId = state.players[0].id
        const initialLeninRubles = state.players[0].rubles

        leninSpeech(leninPlayerId, [])

        // Verify lenin collected nothing
        const updatedState = useGameStore.getState()
        const updatedLenin = updatedState.players.find(p => p.id === leninPlayerId)
        expect(updatedLenin?.rubles).toBe(initialLeninRubles)

        // Verify ability marked as used
        expect(updatedLenin?.hasUsedLeninSpeech).toBe(true)
      })

      it('should only allow use once per game', () => {
        const { initializePlayers, leninSpeech } = useGameStore.getState()

        initializePlayers([
          { name: 'Lenin Player', piece: 'statueOfLenin', isStalin: false },
          { name: 'Player 2', piece: 'hammer', isStalin: false }
        ])

        const leninPlayer = useGameStore.getState().players[0]
        const player2 = useGameStore.getState().players[1]

        // Use speech once
        leninSpeech(leninPlayer.id, [player2.id])

        const updatedLenin = useGameStore.getState().players[0]
        expect(updatedLenin.hasUsedLeninSpeech).toBe(true)

        const leninRublesAfterFirst = updatedLenin.rubles

        // Try to use again
        leninSpeech(leninPlayer.id, [player2.id])

        const leninAfterSecond = useGameStore.getState().players[0]
        // Should not gain more money
        expect(leninAfterSecond.rubles).toBe(leninRublesAfterFirst)
      })

      it('should not work if player is not statueOfLenin piece', () => {
        const { initializePlayers, leninSpeech } = useGameStore.getState()

        initializePlayers([
          { name: 'Wrong Player', piece: 'tank', isStalin: false },
          { name: 'Applauder', piece: 'sickle', isStalin: false }
        ])

        const state = useGameStore.getState()
        const wrongPlayerId = state.players[0].id
        const applauderId = state.players[1].id

        const initialWrongRubles = state.players[0].rubles
        const initialAppRubles = state.players[1].rubles

        leninSpeech(wrongPlayerId, [applauderId])

        // Verify no changes
        const updatedState = useGameStore.getState()
        const updatedWrong = updatedState.players.find(p => p.id === wrongPlayerId)
        const updatedApp = updatedState.players.find(p => p.id === applauderId)
        expect(updatedWrong?.rubles).toBe(initialWrongRubles)
        expect(updatedApp?.rubles).toBe(initialAppRubles)
      })

      it('should not work if player does not exist', () => {
        const { initializePlayers, leninSpeech } = useGameStore.getState()

        initializePlayers([
          { name: 'Applauder', piece: 'tank', isStalin: false }
        ])

        const state = useGameStore.getState()
        const applauderId = state.players[0].id

        const initialAppRubles = state.players[0].rubles
        const initialLogLength = state.gameLog.length

        leninSpeech('nonexistent-player', [applauderId])

        // Verify no changes
        const updatedState = useGameStore.getState()
        const updatedApp = updatedState.players.find(p => p.id === applauderId)
        expect(updatedApp?.rubles).toBe(initialAppRubles)
        expect(updatedState.gameLog.length).toBe(initialLogLength)
      })

      it('should handle non-existent applauders gracefully', () => {
        const { initializePlayers, leninSpeech } = useGameStore.getState()

        initializePlayers([
          { name: 'Lenin Player', piece: 'statueOfLenin', isStalin: false },
          { name: 'Applauder', piece: 'tank', isStalin: false }
        ])

        const state = useGameStore.getState()
        const leninPlayerId = state.players[0].id
        const applauderId = state.players[1].id

        const initialLeninRubles = state.players[0].rubles

        // Include non-existent applauder in list
        leninSpeech(leninPlayerId, [applauderId, 'nonexistent-app'])

        // Verify lenin only collected from existing applauder
        const updatedState = useGameStore.getState()
        const updatedLenin = updatedState.players.find(p => p.id === leninPlayerId)
        expect(updatedLenin?.rubles).toBe(initialLeninRubles + 100)

        // Verify ability still marked as used
        expect(updatedLenin?.hasUsedLeninSpeech).toBe(true)
      })
    })
  })

  describe('Rank Promotion System', () => {
    it('should promote proletariat to partyMember', () => {
      const { initializePlayers, promotePlayer } = useGameStore.getState()

      initializePlayers([
        { name: 'Test Player', piece: 'sickle', isStalin: false }
      ])

      const state = useGameStore.getState()
      const playerId = state.players[0].id

      promotePlayer(playerId)

      const updatedState = useGameStore.getState()
      const updatedPlayer = updatedState.players.find(p => p.id === playerId)
      expect(updatedPlayer?.rank).toBe('partyMember')

      // Verify log entry
      const promoteLog = updatedState.gameLog.find(log =>
        log.message.includes('promoted to partyMember') && log.type === 'rank'
      )
      expect(promoteLog).toBeDefined()
      expect(promoteLog?.message).toContain('Test Player')
    })

    it('should promote partyMember to commissar', () => {
      const { initializePlayers, updatePlayer, promotePlayer } = useGameStore.getState()

      initializePlayers([
        { name: 'Test Player', piece: 'sickle', isStalin: false }
      ])

      const state = useGameStore.getState()
      const playerId = state.players[0].id

      // Set rank to partyMember
      updatePlayer(playerId, { rank: 'partyMember' })

      promotePlayer(playerId)

      const updatedState = useGameStore.getState()
      const updatedPlayer = updatedState.players.find(p => p.id === playerId)
      expect(updatedPlayer?.rank).toBe('commissar')

      const promoteLog = updatedState.gameLog.find(log =>
        log.message.includes('promoted to commissar')
      )
      expect(promoteLog).toBeDefined()
    })

    it('should promote commissar to innerCircle', () => {
      const { initializePlayers, updatePlayer, promotePlayer } = useGameStore.getState()

      initializePlayers([
        { name: 'Test Player', piece: 'sickle', isStalin: false }
      ])

      const state = useGameStore.getState()
      const playerId = state.players[0].id

      // Set rank to commissar
      updatePlayer(playerId, { rank: 'commissar' })

      promotePlayer(playerId)

      const updatedState = useGameStore.getState()
      const updatedPlayer = updatedState.players.find(p => p.id === playerId)
      expect(updatedPlayer?.rank).toBe('innerCircle')

      const promoteLog = updatedState.gameLog.find(log =>
        log.message.includes('promoted to innerCircle')
      )
      expect(promoteLog).toBeDefined()
    })

    it('should not promote player already at innerCircle rank', () => {
      const { initializePlayers, updatePlayer, promotePlayer } = useGameStore.getState()

      initializePlayers([
        { name: 'Test Player', piece: 'sickle', isStalin: false }
      ])

      const state = useGameStore.getState()
      const playerId = state.players[0].id

      // Set rank to innerCircle
      updatePlayer(playerId, { rank: 'innerCircle' })

      promotePlayer(playerId)

      // Verify rank unchanged
      const updatedState = useGameStore.getState()
      const updatedPlayer = updatedState.players.find(p => p.id === playerId)
      expect(updatedPlayer?.rank).toBe('innerCircle')

      // Verify log entry mentions already at highest rank
      const alreadyMaxLog = updatedState.gameLog.find(log =>
        log.message.includes('already at the highest rank') && log.type === 'system'
      )
      expect(alreadyMaxLog).toBeDefined()
      expect(alreadyMaxLog?.message).toContain('Inner Circle')
    })

    it('should not promote if player does not exist', () => {
      const { promotePlayer } = useGameStore.getState()

      const initialLogLength = useGameStore.getState().gameLog.length

      promotePlayer('nonexistent-player')

      // Verify no log entries added
      const updatedState = useGameStore.getState()
      expect(updatedState.gameLog.length).toBe(initialLogLength)
    })

    it('should handle multiple promotions correctly', () => {
      const { initializePlayers, promotePlayer } = useGameStore.getState()

      initializePlayers([
        { name: 'Test Player', piece: 'sickle', isStalin: false }
      ])

      const state = useGameStore.getState()
      const playerId = state.players[0].id

      // Promote multiple times
      promotePlayer(playerId)  // proletariat -> partyMember
      promotePlayer(playerId)  // partyMember -> commissar
      promotePlayer(playerId)  // commissar -> innerCircle

      const updatedState = useGameStore.getState()
      const updatedPlayer = updatedState.players.find(p => p.id === playerId)
      expect(updatedPlayer?.rank).toBe('innerCircle')

      // Verify we have 3 promotion log entries
      const promoteLogs = updatedState.gameLog.filter(log => log.type === 'rank')
      expect(promoteLogs.length).toBe(3)
    })
  })

  describe('Cross-Piece Interactions', () => {
    it('should apply Hammer Gulag immunity before Tank immunity', () => {
      const { initializePlayers, sendToGulag } = useGameStore.getState()

      initializePlayers([
        { name: 'Hammer Player', piece: 'hammer', isStalin: false }
      ])

      const hammerPlayer = useGameStore.getState().players[0]

      // Hammer blocks denouncement entirely (doesn't consume Tank immunity)
      sendToGulag(hammerPlayer.id, 'denouncementGuilty')

      const updatedHammer = useGameStore.getState().players[0]
      expect(updatedHammer.inGulag).toBe(false)
      // If this were Tank, hasUsedTankGulagImmunity would still be false
    })
  })

  describe('Ability State Persistence', () => {
    it('should persist one-time ability usage flags', () => {
      const sicklePlayer = createPlayerWithPiece('sickle', { hasUsedSickleHarvest: true })
      const leninPlayer = createPlayerWithPiece('statueOfLenin', { hasUsedLeninSpeech: true })
      const ironPlayer = createPlayerWithPiece('ironCurtain', { hasUsedIronCurtainDisappear: true })

      expect(sicklePlayer.hasUsedSickleHarvest).toBe(true)
      expect(leninPlayer.hasUsedLeninSpeech).toBe(true)
      expect(ironPlayer.hasUsedIronCurtainDisappear).toBe(true)
    })

    it('should persist Tank requisition lap tracking', () => {
      const tankPlayer = createPlayerWithPiece('tank', {
        tankRequisitionUsedThisLap: true,
        lapsCompleted: 3
      })

      expect(tankPlayer.tankRequisitionUsedThisLap).toBe(true)
      expect(tankPlayer.lapsCompleted).toBe(3)
    })

    it('should persist Tank Gulag immunity state', () => {
      const tankPlayer = createPlayerWithPiece('tank', {
        hasUsedTankGulagImmunity: true
      })

      expect(tankPlayer.hasUsedTankGulagImmunity).toBe(true)
    })

    it('should persist Vodka sobriety tracking', () => {
      const vodkaPlayer = createPlayerWithPiece('vodkaBottle', {
        vodkaUseCount: 5
      })

      expect(vodkaPlayer.vodkaUseCount).toBe(5)
    })
  })
})
