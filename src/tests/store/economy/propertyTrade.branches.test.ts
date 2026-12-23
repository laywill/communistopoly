// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { useGameStore } from '../../../store/gameStore'
import type { Player, Property, TradeItems } from '../../../types/game'

const getPlayer = (id: string): Player => {
  const player = useGameStore.getState().players.find(p => p.id === id)
  if (player == null) throw new Error(`No player ${id}`)
  return player
}

const getProperty = (spaceId: number): Property | undefined =>
  useGameStore.getState().properties.find(p => p.spaceId === spaceId)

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

/** Adds a property record for a space id that does not exist on the board. */
const addOffBoardProperty = (spaceId: number, updates: Partial<Property> = {}): void => {
  useGameStore.setState(state => ({
    properties: [...state.properties, { spaceId, custodianId: null, collectivizationLevel: 0, mortgaged: false, ...updates }]
  }))
}

const lastLog = (): string => {
  const log = useGameStore.getState().gameLog
  return log[log.length - 1].message
}

const items = (overrides: Partial<TradeItems> = {}): TradeItems => ({
  rubles: 0,
  properties: [],
  gulagCards: 0,
  favours: 0,
  ...overrides
})

describe('propertySlice / tradeSlice / debt - branch coverage', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    useGameStore.getState().initializePlayers([
      { name: 'Ivan', piece: 'sickle', isStalin: false },
      { name: 'Olga', piece: 'hammer', isStalin: false },
      { name: 'Stalin', piece: null, isStalin: true }
    ])
  })

  describe('purchaseProperty()', () => {
    it('logs "Unknown" when buying a space id that is not on the board', () => {
      addOffBoardProperty(99)

      useGameStore.getState().purchaseProperty('player-0', 99, 100)

      expect(getPlayer('player-0').rubles).toBe(1400)
      expect(getProperty(99)?.custodianId).toBe('player-0')
      expect(lastLog()).toBe('Ivan became Custodian of Unknown for ₽100')
    })
  })

  describe('mortgageProperty()', () => {
    it('pays nothing and logs "Unknown" for an off-board space', () => {
      addOffBoardProperty(99, { custodianId: 'player-0' })

      useGameStore.getState().mortgageProperty(99)

      expect(getPlayer('player-0').rubles).toBe(1500)
      expect(getProperty(99)?.mortgaged).toBe(true)
      expect(lastLog()).toBe('Ivan mortgaged Unknown for ₽0')
    })

    it('still marks the property mortgaged when the custodian no longer exists', () => {
      patchProperty(6, { custodianId: 'ghost' })

      useGameStore.getState().mortgageProperty(6)

      expect(getProperty(6)?.mortgaged).toBe(true)
      expect(lastLog()).toMatch(/^Unknown mortgaged .+ for ₽\d+$/)
    })
  })

  describe('unmortgageProperty()', () => {
    it('costs nothing and logs "Unknown" for an off-board space', () => {
      addOffBoardProperty(99, { custodianId: 'player-0', mortgaged: true })

      useGameStore.getState().unmortgageProperty(99, 'player-0')

      expect(getPlayer('player-0').rubles).toBe(1500)
      expect(getProperty(99)?.mortgaged).toBe(false)
      expect(lastLog()).toBe('Ivan unmortgaged Unknown for ₽0')
    })
  })

  describe('transferProperty()', () => {
    it('gives the property to the new owner when the old custodian no longer exists', () => {
      patchProperty(6, { custodianId: 'ghost' })

      useGameStore.getState().transferProperty('6', 'player-1')

      expect(getProperty(6)?.custodianId).toBe('player-1')
      expect(getPlayer('player-1').properties).toEqual(['6'])
    })

    it('removes the property from the old owner even when the new custodian does not exist', () => {
      patchProperty(6, { custodianId: 'player-0' })
      patchPlayer('player-0', { properties: ['6', '8'] })

      useGameStore.getState().transferProperty('6', 'ghost')

      expect(getProperty(6)?.custodianId).toBe('ghost')
      expect(getPlayer('player-0').properties).toEqual(['8'])
    })

    it('leaves the players array untouched when neither custodian is a known player', () => {
      const playersBefore = useGameStore.getState().players

      useGameStore.getState().transferProperty('6', 'ghost')

      expect(getProperty(6)?.custodianId).toBe('ghost')
      expect(useGameStore.getState().players).toBe(playersBefore)
    })
  })

  describe('acceptTrade()', () => {
    const seedTrade = (offering: TradeItems, requesting: TradeItems): void => {
      useGameStore.setState({
        activeTradeOffers: [{
          id: 'trade-1',
          fromPlayerId: 'player-0',
          toPlayerId: 'player-1',
          offering,
          requesting,
          status: 'pending',
          timestamp: new Date()
        }]
      })
    }

    const CANCELLED = 'Trade from Ivan to Olga was cancelled: a property in it is no longer held by the party trading it'

    /** Asserts the trade was withdrawn and nothing changed hands. */
    const expectCancelled = (rublesBefore: { ivan: number, olga: number }): void => {
      expect(useGameStore.getState().activeTradeOffers).toEqual([])
      expect(getPlayer('player-0').rubles).toBe(rublesBefore.ivan)
      expect(getPlayer('player-1').rubles).toBe(rublesBefore.olga)
      expect(lastLog()).toBe(CANCELLED)
    }

    const rubles = (): { ivan: number, olga: number } => ({
      ivan: getPlayer('player-0').rubles,
      olga: getPlayer('player-1').rubles
    })

    it('cancels the trade when the proposer no longer holds an offered property (#332)', () => {
      // Property 6 was liquidated to the State after the offer was made.
      patchProperty(6, { custodianId: null })
      patchProperty(8, { custodianId: 'player-1' })
      patchPlayer('player-1', { properties: ['8'] })
      seedTrade(items({ properties: ['6'] }), items({ properties: ['8'], rubles: 50 }))
      const before = rubles()

      useGameStore.getState().acceptTrade('trade-1')

      expectCancelled(before)
      expect(getProperty(6)?.custodianId).toBeNull()
      expect(getProperty(8)?.custodianId).toBe('player-1')
      expect(getPlayer('player-0').properties).toEqual([])
      expect(getPlayer('player-1').properties).toEqual(['8'])
    })

    it('cancels the trade when the partner no longer holds a requested property (#332)', () => {
      patchProperty(6, { custodianId: 'player-0' })
      patchPlayer('player-0', { properties: ['6'] })
      // Property 8 now belongs to a third party (Stalin's seat stands in here).
      patchProperty(8, { custodianId: 'player-2' })
      patchPlayer('player-2', { properties: ['8'] })
      seedTrade(items({ properties: ['6'], rubles: 100 }), items({ properties: ['8'] }))
      const before = rubles()

      useGameStore.getState().acceptTrade('trade-1')

      expectCancelled(before)
      expect(getProperty(6)?.custodianId).toBe('player-0')
      expect(getProperty(8)?.custodianId).toBe('player-2')
      expect(getPlayer('player-0').properties).toEqual(['6'])
      expect(getPlayer('player-2').properties).toEqual(['8'])
    })

    it('cancels the trade when an offered property id has no property record', () => {
      seedTrade(items({ properties: ['99'] }), items())
      const before = rubles()

      useGameStore.getState().acceptTrade('trade-1')

      expectCancelled(before)
      expect(getProperty(99)).toBeUndefined()
      expect(getPlayer('player-1').properties).toEqual([])
    })

    it('cancels the trade when the same property appears on both sides', () => {
      patchProperty(6, { custodianId: 'player-0' })
      patchPlayer('player-0', { properties: ['6'] })
      seedTrade(items({ properties: ['6'] }), items({ properties: ['6'] }))
      const before = rubles()

      useGameStore.getState().acceptTrade('trade-1')

      expectCancelled(before)
      expect(getProperty(6)?.custodianId).toBe('player-0')
      expect(getPlayer('player-0').properties).toEqual(['6'])
    })
  })

  describe('createDebt()', () => {
    it('names an unknown creditor as "Unknown" in the log', () => {
      useGameStore.getState().createDebt('player-0', 'ghost', 75, 'unpaid quota')

      expect(getPlayer('player-0').debt?.amount).toBe(75)
      expect(lastLog()).toContain('owes ₽75 to Unknown - unpaid quota')
    })
  })
})
