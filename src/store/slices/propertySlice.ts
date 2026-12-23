// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { StateCreator } from 'zustand'
import type { GameStore } from '../types/storeTypes'
import type { Player, Property } from '../../types/game'
import { BOARD_SPACES, getSpaceById } from '../../data/spaces'
import { COLLECTIVE_FARM_SPACE_IDS, MORTGAGE_VALUE_RATIO, UNMORTGAGE_COST_RATIO } from '../constants'

// Slice state interface
export interface PropertySliceState {
  properties: Property[]
}

// Slice actions interface
export interface PropertySliceActions {
  initializeProperties: () => void
  setPropertyCustodian: (spaceId: number, custodianId: string | null) => void
  updateCollectivizationLevel: (spaceId: number, level: number) => void
  purchaseProperty: (playerId: string, spaceId: number, price: number) => void
  mortgageProperty: (spaceId: number) => void
  unmortgageProperty: (spaceId: number, playerId: string) => void
  transferProperty: (propertyId: string, newCustodianId: string) => void
  payQuota: (payerId: string, custodianId: string, amount: number) => void
}

// Combined slice type
export type PropertySlice = PropertySliceState & PropertySliceActions

// Initial state for this slice
export const initialPropertyState: PropertySliceState = {
  properties: []
}

// Slice creator with full typing
export const createPropertySlice: StateCreator<
  GameStore,
  [],
  [],
  PropertySlice
> = (set, get) => ({
  ...initialPropertyState,

  initializeProperties: () => {
    const properties: Property[] = BOARD_SPACES
      .filter((space) => space.type === 'property' || space.type === 'railway' || space.type === 'utility')
      .map((space) => ({
        spaceId: space.id,
        custodianId: null, // All start owned by the STATE
        collectivizationLevel: 0,
        mortgaged: false
      }))

    set({ properties })
  },

  setPropertyCustodian: (spaceId, custodianId) => {
    set((state) => ({
      properties: state.properties.map((prop) =>
        prop.spaceId === spaceId ? { ...prop, custodianId } : prop
      )
    }))
  },

  updateCollectivizationLevel: (spaceId, level) => {
    set((state) => ({
      properties: state.properties.map((prop) =>
        prop.spaceId === spaceId ? { ...prop, collectivizationLevel: level } : prop
      )
    }))
  },

  purchaseProperty: (playerId, spaceId, price) => {
    const state = get()
    const player = state.players.find((p) => p.id === playerId)
    if (player == null || player.rubles < price) return

    // TANK ABILITY: Cannot control any Collective Farm properties
    if (player.piece === 'tank' && (COLLECTIVE_FARM_SPACE_IDS as readonly number[]).includes(spaceId)) {
      const space = getSpaceById(spaceId)
      get().addLogEntry({
        type: 'system',
        message: `${player.name}'s Tank cannot control Collective Farm properties! ${space?.name ?? 'Property'} purchase blocked.`,
        playerId
      })
      set({ pendingAction: null, turnPhase: 'post-turn' })
      return
    }

    // Deduct rubles
    get().updatePlayer(playerId, {
      rubles: player.rubles - price,
      properties: [...player.properties, spaceId.toString()]
    })

    // Set custodian
    get().setPropertyCustodian(spaceId, playerId)

    // Add to treasury
    get().adjustTreasury(price)

    const space = getSpaceById(spaceId)
    get().addLogEntry({
      type: 'property',
      message: `${player.name} became Custodian of ${space?.name ?? 'Unknown'} for ₽${String(price)}`,
      playerId
    })
  },

  mortgageProperty: (spaceId) => {
    const state = get()
    const property = state.properties.find((p) => p.spaceId === spaceId)
    if (property?.custodianId == null) return
    // The rules: improvements must be liquidated first, and a property can
    // only be mortgaged once. Callers check this too; the store enforces it (#349).
    if (property.mortgaged || property.collectivizationLevel > 0) return

    const space = getSpaceById(spaceId)
    const mortgageValue = Math.floor((space?.baseCost ?? 0) * MORTGAGE_VALUE_RATIO)

    // The State pays the player half the base cost (#335). Like other State
    // payouts, the player is paid in full; adjustTreasury floors the treasury at zero.
    const player = state.players.find((p) => p.id === property.custodianId)
    if (player != null) {
      const newRubles: number = (player.rubles) + mortgageValue
      get().updatePlayer(player.id, { rubles: newRubles })
      get().adjustTreasury(-mortgageValue)
    }

    // Mark as mortgaged
    set((state) => ({
      properties: state.properties.map((prop) =>
        prop.spaceId === spaceId ? { ...prop, mortgaged: true } : prop
      )
    }))

    get().addLogEntry({
      type: 'property',
      message: `${player?.name ?? 'Unknown'} mortgaged ${space?.name ?? 'Unknown'} for ₽${String(mortgageValue)}`,
      playerId: property.custodianId
    })
  },

  unmortgageProperty: (spaceId, playerId) => {
    const state = get()
    const property = state.properties.find((p) => p.spaceId === spaceId)
    const player = state.players.find((p) => p.id === playerId)
    if (property == null || player == null) return
    // Nothing to pay off: don't charge for a property that isn't mortgaged.
    // Only its custodian may pay it off.
    if (!property.mortgaged || property.custodianId !== playerId) return

    const space = getSpaceById(spaceId)
    const unmortgageCost = Math.floor((space?.baseCost ?? 0) * UNMORTGAGE_COST_RATIO)

    if (player.rubles < unmortgageCost) return

    // The player repays the State, with interest (#335)
    get().updatePlayer(playerId, { rubles: player.rubles - unmortgageCost })
    get().adjustTreasury(unmortgageCost)

    // Unmark mortgaged
    set((state) => ({
      properties: state.properties.map((prop) =>
        prop.spaceId === spaceId ? { ...prop, mortgaged: false } : prop
      )
    }))

    get().addLogEntry({
      type: 'property',
      message: `${player.name} unmortgaged ${space?.name ?? 'Unknown'} for ₽${String(unmortgageCost)}`,
      playerId
    })
  },

  transferProperty: (propertyId, newCustodianId) => {
    const state = get()
    const spaceId = parseInt(propertyId)
    const property = state.properties.find((p) => p.spaceId === spaceId)
    if (property == null) return

    const oldCustodianId = property.custodianId

    // Update property custodian
    get().setPropertyCustodian(spaceId, newCustodianId)

    // Accumulate the old and new custodians' `properties` array updates so
    // both commit in a single set() call rather than one set() per
    // updatePlayer call, mirroring the pattern established in
    // tradeSlice.acceptTrade (#241) and pieceAbilitiesSlice (#243).
    const patches = new Map<string, Partial<Player>>()

    // Remove from old owner's properties array
    if (oldCustodianId != null) {
      const oldOwner = state.players.find((p) => p.id === oldCustodianId)
      if (oldOwner != null) {
        patches.set(oldCustodianId, { properties: oldOwner.properties.filter((id) => id !== propertyId) })
      }
    }

    // Add to new owner's properties array
    const newOwner = state.players.find((p) => p.id === newCustodianId)
    if (newOwner != null) {
      patches.set(newCustodianId, { properties: [...newOwner.properties, propertyId] })
    }

    if (patches.size > 0) {
      set((current) => ({
        players: current.players.map((p) => patches.has(p.id) ? { ...p, ...patches.get(p.id) } : p)
      }))
    }
  },

  // Transfer rubles between two players and log the payment
  payQuota: (payerId, custodianId, amount) => {
    const state = get()
    const payer = state.players.find((p) => p.id === payerId)
    const custodian = state.players.find((p) => p.id === custodianId)
    if (payer == null || custodian == null) return

    // Transfer rubles - fetch fresh custodian balance after payer update
    get().updatePlayer(payerId, { rubles: payer.rubles - amount })
    const freshCustodian = get().players.find(p => p.id === custodianId)
    if (freshCustodian != null) {
      get().updatePlayer(custodianId, { rubles: freshCustodian.rubles + amount })
    }

    get().addLogEntry({
      type: 'payment',
      message: `${payer.name} paid ₽${String(amount)} quota to ${custodian.name}`,
      playerId: payerId
    })
  }
})
