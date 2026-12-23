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

    const cancelledLog = (stale: string): string =>
      `Trade from Ivan to Olga was cancelled. No longer held by the party trading it: ${stale}`

    /** Asserts the trade was withdrawn, nothing changed hands and the stale properties were named. */
    const expectCancelled = (before: Player[], stale: string): void => {
      expect(useGameStore.getState().activeTradeOffers).toEqual([])
      expect(useGameStore.getState().players).toEqual(before)
      expect(lastLog()).toBe(cancelledLog(stale))
    }

    it('cancels the trade when the proposer no longer holds an offered property (#332)', () => {
      // Kolkhoz Sunrise (6) was liquidated to the State after the offer was made.
      patchProperty(6, { custodianId: null })
      patchProperty(8, { custodianId: 'player-1' })
      patchPlayer('player-0', { hasFreeFromGulagCard: true, owesFavourTo: ['player-1'] })
      patchPlayer('player-1', { properties: ['8'], owesFavourTo: ['player-0'] })
      seedTrade(
        items({ properties: ['6'], gulagCards: 1, favours: 1 }),
        items({ properties: ['8'], rubles: 50, favours: 1 })
      )
      const before = useGameStore.getState().players

      useGameStore.getState().acceptTrade('trade-1')

      // Rubles, property lists, Gulag cards and favours are all unchanged.
      expectCancelled(before, 'Kolkhoz Sunrise')
      expect(getProperty(6)?.custodianId).toBeNull()
      expect(getProperty(8)?.custodianId).toBe('player-1')
    })

    it('cancels the trade when the partner no longer holds a requested property (#332)', () => {
      patchProperty(6, { custodianId: 'player-0' })
      patchPlayer('player-0', { properties: ['6'] })
      // Kolkhoz Progress (8) has since passed to a third player, Boris.
      useGameStore.setState(state => ({
        players: [...state.players, { ...getPlayer('player-1'), id: 'player-3', name: 'Boris', properties: ['8'] }]
      }))
      patchProperty(8, { custodianId: 'player-3' })
      seedTrade(items({ properties: ['6'], rubles: 100 }), items({ properties: ['8'] }))
      const before = useGameStore.getState().players

      useGameStore.getState().acceptTrade('trade-1')

      expectCancelled(before, 'Kolkhoz Progress')
      expect(getProperty(6)?.custodianId).toBe('player-0')
      expect(getProperty(8)?.custodianId).toBe('player-3')
    })

    it('cancels the trade when an offered property id has no property record', () => {
      seedTrade(items({ properties: ['99'] }), items())
      const before = useGameStore.getState().players

      useGameStore.getState().acceptTrade('trade-1')

      expectCancelled(before, 'Unknown')
      expect(getProperty(99)).toBeUndefined()
    })

    it('cancels the trade when the same property appears on both sides, naming it once', () => {
      patchProperty(6, { custodianId: 'player-0' })
      patchPlayer('player-0', { properties: ['6'] })
      seedTrade(items({ properties: ['6'] }), items({ properties: ['6'] }))
      const before = useGameStore.getState().players

      useGameStore.getState().acceptTrade('trade-1')

      expectCancelled(before, 'Kolkhoz Sunrise')
      expect(getProperty(6)?.custodianId).toBe('player-0')
    })

    it('names every stale property on both sides', () => {
      seedTrade(items({ properties: ['6'] }), items({ properties: ['8'] }))
      const before = useGameStore.getState().players

      useGameStore.getState().acceptTrade('trade-1')

      expectCancelled(before, 'Kolkhoz Sunrise, Kolkhoz Progress')
    })

    it('transfers a property listed twice on one side only once', () => {
      patchProperty(6, { custodianId: 'player-0' })
      patchPlayer('player-0', { properties: ['6'] })
      seedTrade(items({ properties: ['6', '6'] }), items())

      useGameStore.getState().acceptTrade('trade-1')

      expect(getProperty(6)?.custodianId).toBe('player-1')
      expect(getPlayer('player-0').properties).toEqual([])
      expect(getPlayer('player-1').properties).toEqual(['6'])
    })

    describe('rechecks everything else in a stale offer (#351)', () => {
      /** Asserts the trade was withdrawn with this reason and nothing changed hands. */
      const expectCancelledFor = (before: Player[], reason: string): void => {
        const result = useGameStore.getState().acceptTrade('trade-1')

        expect(result).toEqual({ accepted: false, reason })
        expect(useGameStore.getState().activeTradeOffers).toEqual([])
        expect(useGameStore.getState().players).toEqual(before)
        expect(lastLog()).toBe(`Trade from Ivan to Olga was cancelled. ${reason}`)
      }

      it('reports a trade that went through', () => {
        seedTrade(items({ rubles: 100 }), items())

        expect(useGameStore.getState().acceptTrade('trade-1')).toEqual({ accepted: true })
      })

      it('cancels when an offered property has been mortgaged since', () => {
        patchProperty(6, { custodianId: 'player-0', mortgaged: true })
        patchPlayer('player-0', { properties: ['6'] })
        seedTrade(items({ properties: ['6'] }), items({ rubles: 50 }))
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Mortgaged since the offer was made: Kolkhoz Sunrise')
        expect(getProperty(6)?.custodianId).toBe('player-0')
      })

      it('cancels when a requested property has been mortgaged since', () => {
        patchProperty(8, { custodianId: 'player-1', mortgaged: true })
        patchPlayer('player-1', { properties: ['8'] })
        seedTrade(items({ rubles: 50 }), items({ properties: ['8'] }))
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Mortgaged since the offer was made: Kolkhoz Progress')
      })

      it('cancels when the proposer can no longer pay the rubles offered', () => {
        patchPlayer('player-0', { rubles: 99 })
        seedTrade(items({ rubles: 100 }), items())
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Ivan no longer has ₽100')
      })

      it('cancels when the partner can no longer pay the rubles requested', () => {
        patchPlayer('player-1', { rubles: 10 })
        seedTrade(items(), items({ rubles: 100 }))
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Olga no longer has ₽100')
      })

      it('cancels rather than skip a Gulag card the proposer has since used', () => {
        seedTrade(items({ gulagCards: 1 }), items({ rubles: 50 }))
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Ivan no longer holds a Gulag card')
      })

      it('cancels rather than skip a Gulag card the partner has since used', () => {
        seedTrade(items({ rubles: 50 }), items({ gulagCards: 1 }))
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Olga no longer holds a Gulag card')
      })

      it('cancels when fewer offered favours are still owed', () => {
        patchPlayer('player-0', { owesFavourTo: ['player-1'] })
        seedTrade(items({ favours: 2 }), items())
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Ivan owes Olga 1 favour(s), not 2')
      })

      it('cancels when fewer requested favours are still owed', () => {
        seedTrade(items(), items({ favours: 1 }))
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Olga owes Ivan 0 favour(s), not 1')
      })

      it('gives every reason when several items have gone stale', () => {
        patchPlayer('player-0', { rubles: 0 })
        seedTrade(items({ rubles: 100, properties: ['6'] }), items({ gulagCards: 1 }))
        const before = useGameStore.getState().players

        expectCancelledFor(
          before,
          'No longer held by the party trading it: Kolkhoz Sunrise. Ivan no longer has ₽100. Olga no longer holds a Gulag card'
        )
      })

      it('reports an offer that no longer exists', () => {
        expect(useGameStore.getState().acceptTrade('trade-gone')).toEqual({
          accepted: false,
          reason: 'This trade offer no longer exists'
        })
      })

      it('reports an offer whose players have left the game', () => {
        useGameStore.setState({
          activeTradeOffers: [{
            id: 'trade-1',
            fromPlayerId: 'ghost',
            toPlayerId: 'player-1',
            offering: items(),
            requesting: items(),
            status: 'pending',
            timestamp: new Date()
          }]
        })

        expect(useGameStore.getState().acceptTrade('trade-1')).toEqual({
          accepted: false,
          reason: 'A player in this trade is no longer in the game'
        })
        expect(useGameStore.getState().activeTradeOffers).toEqual([])
      })

      it('cancels rather than give a Gulag card to a player who already holds one', () => {
        patchPlayer('player-0', { hasFreeFromGulagCard: true })
        patchPlayer('player-1', { hasFreeFromGulagCard: true })
        seedTrade(items({ gulagCards: 1 }), items({ rubles: 50 }))
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Olga already holds a Gulag card')
      })

      it('cancels a Gulag card swap, which would leave one player without a card', () => {
        patchPlayer('player-0', { hasFreeFromGulagCard: true })
        patchPlayer('player-1', { hasFreeFromGulagCard: true })
        seedTrade(items({ gulagCards: 1 }), items({ gulagCards: 1 }))
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Olga already holds a Gulag card. Ivan already holds a Gulag card')
      })

      it('cancels when the proposer has been eliminated', () => {
        patchPlayer('player-0', { isEliminated: true })
        seedTrade(items({ rubles: 50 }), items())
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Ivan is no longer in the game')
      })

      it('cancels when the partner has been eliminated', () => {
        patchPlayer('player-1', { isEliminated: true })
        seedTrade(items({ rubles: 50 }), items())
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Olga is no longer in the game')
      })

      it('cancels when the partner has been sent to the Gulag', () => {
        patchPlayer('player-1', { inGulag: true })
        seedTrade(items({ rubles: 50 }), items())
        const before = useGameStore.getState().players

        expectCancelledFor(before, 'Olga has been sent to the Gulag')
      })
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
