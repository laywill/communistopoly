// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { useGameStore } from '../../../store/gameStore'
import type { Player, Property } from '../../../types/game'

const THREE_HOURS_MS = 3 * 60 * 60 * 1000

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

const patchProperty = (spaceId: number, updates: Partial<Property>): void => {
  useGameStore.setState(state => ({
    properties: state.properties.map(p => p.spaceId === spaceId ? { ...p, ...updates } : p)
  }))
}

describe('core slices - branch coverage', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    useGameStore.getState().initializePlayers([
      { name: 'Ivan', piece: 'sickle', isStalin: false },
      { name: 'Olga', piece: 'hammer', isStalin: false },
      { name: 'Pavel', piece: 'statueOfLenin', isStalin: false },
      { name: 'Stalin', piece: null, isStalin: true }
    ])
  })

  describe('movementSlice', () => {
    it('movePlayer ignores an unknown player', () => {
      const before = useGameStore.getState()

      useGameStore.getState().movePlayer('ghost', 5)

      expect(useGameStore.getState().players).toBe(before.players)
      expect(useGameStore.getState().gameLog).toBe(before.gameLog)
    })

    it('movePlayer logs "Unknown" for a starting position that is off the board', () => {
      patchPlayer('player-0', { position: 45 })

      useGameStore.getState().movePlayer('player-0', 0)

      // (45 + 0) % 40 = 5, Moscow Station; 45 >= 40 counts as passing STOY
      expect(getPlayer('player-0').position).toBe(5)
      expect(getPlayer('player-0').lapsCompleted).toBe(1)
      const movement = useGameStore.getState().gameLog.find(e => e.type === 'movement')
      expect(movement?.message).toBe('Ivan moved from Unknown to Moscow Station')
    })

    it('resolveCurrentSpace ignores an unknown player', () => {
      useGameStore.setState({ turnPhase: 'resolving' })

      useGameStore.getState().resolveCurrentSpace('ghost')

      expect(useGameStore.getState().turnPhase).toBe('resolving')
      expect(useGameStore.getState().pendingAction).toBeNull()
    })

    it('resolveCurrentSpace ends the turn when the player stands on an off-board position', () => {
      patchPlayer('player-0', { position: 45 })
      useGameStore.setState({ turnPhase: 'resolving' })

      useGameStore.getState().resolveCurrentSpace('player-0')

      expect(useGameStore.getState().turnPhase).toBe('post-turn')
      expect(useGameStore.getState().pendingAction).toBeNull()
    })

    it('resolveCurrentSpace names a missing custodian of a mortgaged property as "unknown"', () => {
      patchPlayer('player-0', { position: 6 })
      patchProperty(6, { custodianId: 'ghost', mortgaged: true })
      useGameStore.setState({ turnPhase: 'resolving' })

      useGameStore.getState().resolveCurrentSpace('player-0')

      const state = useGameStore.getState()
      expect(state.turnPhase).toBe('post-turn')
      expect(state.pendingAction).toBeNull()
      expect(state.gameLog[state.gameLog.length - 1].message).toContain('(mortgaged by unknown) - no quota charged')
    })
  })

  describe('diceSlice.finishRolling()', () => {
    it('sends the current player to the Gulag on a third consecutive double', () => {
      useGameStore.setState({ currentPlayerIndex: 0, dice: [3, 3], doublesCount: 2, isRolling: true })

      useGameStore.getState().finishRolling()

      const state = useGameStore.getState()
      expect(getPlayer('player-0').inGulag).toBe(true)
      expect(getPlayer('player-0').position).toBe(10)
      expect(state.doublesCount).toBe(0)
      expect(state.isRolling).toBe(false)
    })
  })

  describe('gameEndSlice.checkGameEnd()', () => {
    it('declares the wealthiest active player the winner once the time limit passes', () => {
      patchPlayer('player-0', { rubles: 500 })
      patchPlayer('player-1', { rubles: 2500 })
      patchPlayer('player-2', { rubles: 1500 })
      useGameStore.setState(state => ({
        gameStatistics: { ...state.gameStatistics, gameStartTime: new Date(Date.now() - THREE_HOURS_MS - 1000) }
      }))

      const result = useGameStore.getState().checkGameEnd()

      const state = useGameStore.getState()
      expect(result).toBe('timeout')
      expect(state.gamePhase).toBe('ended')
      expect(state.gameEndCondition).toBe('timeout')
      expect(state.winnerId).toBe('player-1')
      expect(state.gameLog.some(e => e.message === 'Game Over: Time Limit Reached!')).toBe(true)
    })

    it('returns null while the game is still within the time limit', () => {
      expect(useGameStore.getState().checkGameEnd()).toBeNull()
      expect(useGameStore.getState().gamePhase).not.toBe('ended')
    })
  })

  describe('gamePhaseSlice', () => {
    it('setGamePhase sets the phase directly', () => {
      useGameStore.getState().setGamePhase('playing')
      expect(useGameStore.getState().gamePhase).toBe('playing')
    })

    it('startNewGame resets to the setup phase with no players', () => {
      useGameStore.setState({ roundNumber: 7 })

      useGameStore.getState().startNewGame()

      const state = useGameStore.getState()
      expect(state.gamePhase).toBe('setup')
      expect(state.players).toEqual([])
      expect(state.roundNumber).toBe(1)
    })

    it('initializePlayers defaults the current player to index 0 when every player is Stalin', () => {
      useGameStore.getState().initializePlayers([{ name: 'Stalin', piece: null, isStalin: true }])

      const state = useGameStore.getState()
      expect(state.currentPlayerIndex).toBe(0)
      expect(state.stalinPlayerId).toBe('player-0')
      expect(state.stateTreasury).toBe(0)
    })
  })

  describe('playerSlice', () => {
    it('setCurrentPlayer changes the current player index', () => {
      useGameStore.getState().setCurrentPlayer(2)
      expect(useGameStore.getState().currentPlayerIndex).toBe(2)
    })

    it('demotePlayer ignores an unknown player', () => {
      const before = useGameStore.getState()

      useGameStore.getState().demotePlayer('ghost')

      expect(useGameStore.getState().players).toBe(before.players)
      expect(useGameStore.getState().gameLog).toBe(before.gameLog)
    })
  })
})
