// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { StateCreator } from 'zustand'
import type { GameStore } from '../types/storeTypes'
import type { TradeOffer, TradeItems, Player, Property } from '../../types/game'
import { BREAD_LOAF_WEALTH_CAP } from '../constants'
import { getSpaceById } from '../../data/spaces'

// Slice state interface
export interface TradeSliceState {
  activeTradeOffers: TradeOffer[]
}

// Slice actions interface
export interface TradeSliceActions {
  proposeTrade: (fromPlayerId: string, toPlayerId: string, items: { offering: TradeItems, requesting: TradeItems }) => void
  acceptTrade: (tradeId: string) => AcceptTradeResult
  rejectTrade: (tradeId: string) => void
}

/** Whether a trade went through, and if not, why it was cancelled */
export type AcceptTradeResult = { accepted: true } | { accepted: false, reason: string }

// Combined slice type
export type TradeSlice = TradeSliceState & TradeSliceActions

// Initial state for this slice
export const initialTradeState: TradeSliceState = {
  activeTradeOffers: []
}

// Removes the first `count` favours owed to `creditorId`, leaving favours owed
// to other players untouched. Counts matching entries, not array positions.
const releaseFavours = (owesFavourTo: string[], creditorId: string, count: number): string[] => {
  let remaining = count
  return owesFavourTo.filter((id) => {
    if (remaining > 0 && id === creditorId) {
      remaining--
      return false
    }
    return true
  })
}

const propertyNames = (ids: string[]): string =>
  [...new Set(ids)].map((id) => getSpaceById(parseInt(id))?.name ?? 'Unknown').join(', ')

// Anything in an offer can change between proposal and acceptance: a property
// is sold, liquidated or mortgaged, rubles are spent, the Gulag card is used,
// favours are released. Returns a reason for each item a side can no longer
// give; an empty list means the trade can go through as offered (#332, #351).
const findStaleReasons = (trade: TradeOffer, fromPlayer: Player, toPlayer: Player, properties: Property[]): string[] => {
  const sides = [
    { giver: fromPlayer, receiver: toPlayer, items: trade.offering },
    { giver: toPlayer, receiver: fromPlayer, items: trade.requesting }
  ]
  const propertyAt = (id: string): Property | undefined => properties.find((p) => String(p.spaceId) === id)

  const notHeld = sides.flatMap(({ giver, items }) =>
    items.properties.filter((id) => propertyAt(id)?.custodianId !== giver.id))
  const mortgaged = sides.flatMap(({ giver, items }) =>
    items.properties.filter((id) => propertyAt(id)?.custodianId === giver.id && propertyAt(id)?.mortgaged === true))

  const reasons: string[] = []
  // Who may trade: the same rule TradeModal uses to list partners
  if (fromPlayer.isEliminated) reasons.push(`${fromPlayer.name} is no longer in the game`)
  if (toPlayer.isEliminated) reasons.push(`${toPlayer.name} is no longer in the game`)
  else if (toPlayer.inGulag) reasons.push(`${toPlayer.name} has been sent to the Gulag`)

  if (notHeld.length > 0) reasons.push(`No longer held by the party trading it: ${propertyNames(notHeld)}`)
  if (mortgaged.length > 0) reasons.push(`Mortgaged since the offer was made: ${propertyNames(mortgaged)}`)

  for (const { giver, receiver, items } of sides) {
    if (items.rubles > giver.rubles) {
      reasons.push(`${giver.name} no longer has ₽${String(items.rubles)}`)
    }
    if (items.gulagCards > 0 && !giver.hasFreeFromGulagCard) {
      reasons.push(`${giver.name} no longer holds a Gulag card`)
    }
    // A player holds at most one card (a flag), so a second would be lost.
    // This also refuses swapping cards, which would leave one player without.
    if (items.gulagCards > 0 && receiver.hasFreeFromGulagCard) {
      reasons.push(`${receiver.name} already holds a Gulag card`)
    }
    const favoursOwed = giver.owesFavourTo.filter((id) => id === receiver.id).length
    if (items.favours > favoursOwed) {
      reasons.push(`${giver.name} owes ${receiver.name} ${String(favoursOwed)} favour(s), not ${String(items.favours)}`)
    }
  }
  return reasons
}

// Slice creator with full typing
export const createTradeSlice: StateCreator<
  GameStore,
  [],
  [],
  TradeSlice
> = (set, get) => ({
  ...initialTradeState,

  proposeTrade: (fromPlayerId, toPlayerId, items) => {
    const state = get()
    const fromPlayer = state.players.find((p) => p.id === fromPlayerId)
    const toPlayer = state.players.find((p) => p.id === toPlayerId)

    if ((fromPlayer == null) || (toPlayer == null)) return

    const tradeOffer: TradeOffer = {
      id: `trade-${crypto.randomUUID()}`,
      fromPlayerId,
      toPlayerId,
      offering: items.offering,
      requesting: items.requesting,
      status: 'pending',
      timestamp: new Date()
    }

    set((state) => ({
      activeTradeOffers: [...state.activeTradeOffers, tradeOffer]
    }))

    get().addLogEntry({
      type: 'system',
      message: `${fromPlayer.name} proposed a trade to ${toPlayer.name}`,
      playerId: fromPlayerId
    })

    // Show trade response modal to the receiving player
    get().setPendingAction({
      type: 'trade-response',
      data: { tradeOfferId: tradeOffer.id }
    })
  },

  acceptTrade: (tradeId) => {
    const state = get()
    const trade = state.activeTradeOffers.find((t) => t.id === tradeId)
    if (trade == null) return { accepted: false, reason: 'This trade offer no longer exists' }

    const fromPlayer = state.players.find((p) => p.id === trade.fromPlayerId)
    const toPlayer = state.players.find((p) => p.id === trade.toPlayerId)
    if ((fromPlayer == null) || (toPlayer == null)) {
      // Nobody to give it to: withdraw the offer
      set((current) => ({
        activeTradeOffers: current.activeTradeOffers.filter((t) => t.id !== tradeId)
      }))
      return { accepted: false, reason: 'A player in this trade is no longer in the game' }
    }

    // If the offer has gone stale since it was made, withdraw it rather than
    // carry out part of it (#332, #351)
    const staleReasons = findStaleReasons(trade, fromPlayer, toPlayer, state.properties)
    if (staleReasons.length > 0) {
      const reason = staleReasons.join('. ')
      set((current) => ({
        activeTradeOffers: current.activeTradeOffers.filter((t) => t.id !== tradeId)
      }))
      get().addLogEntry({
        type: 'system',
        message: `Trade from ${fromPlayer.name} to ${toPlayer.name} was cancelled. ${reason}`,
        playerId: toPlayer.id
      })
      return { accepted: false, reason }
    }

    // Accumulate every player/property change this trade causes so the
    // whole thing can be committed in a single set() call, rather than the
    // one set() per field that updatePlayer/transferProperty/
    // setPropertyCustodian would otherwise each trigger individually.
    const playerPatches = new Map<string, Player>()
    const custodianPatches = new Map<number, string>()

    const readPlayer = (id: string): Player | undefined =>
      playerPatches.get(id) ?? state.players.find((p) => p.id === id)

    // Mirrors updatePlayer's Bread Loaf wealth-cap enforcement (donating
    // the excess to the State and logging it), so batching these writes
    // doesn't change that behaviour.
    const applyPlayerUpdate = (id: string, updates: Partial<Player>): void => {
      const player = readPlayer(id)
      if (player == null) return

      const resolvedUpdates = { ...updates }
      if (player.piece === 'breadLoaf' && resolvedUpdates.rubles !== undefined && resolvedUpdates.rubles > BREAD_LOAF_WEALTH_CAP) {
        const excess = resolvedUpdates.rubles - BREAD_LOAF_WEALTH_CAP
        resolvedUpdates.rubles = BREAD_LOAF_WEALTH_CAP

        get().adjustTreasury(excess)
        get().addLogEntry({
          type: 'payment',
          message: `${player.name}'s Bread Loaf forces donation of ₽${String(excess)} to the State (max ${String(BREAD_LOAF_WEALTH_CAP)}₽)`,
          playerId: id
        })
      }

      playerPatches.set(id, { ...player, ...resolvedUpdates })
    }

    // Mirrors transferProperty: moves a property's custodianship and keeps
    // both parties' `properties` arrays in sync. Ownership was checked above,
    // so the giver is always the property's current custodian.
    const applyPropertyTransfer = (propertyId: string, giver: Player, receiver: Player): void => {
      custodianPatches.set(parseInt(propertyId), receiver.id)
      const currentGiver = playerPatches.get(giver.id) ?? giver
      applyPlayerUpdate(giver.id, { properties: currentGiver.properties.filter((id) => id !== propertyId) })
      const currentReceiver = playerPatches.get(receiver.id) ?? receiver
      applyPlayerUpdate(receiver.id, { properties: [...currentReceiver.properties, propertyId] })
    }

    // Calculate net ruble transfer
    const fromPlayerRubleChange = -trade.offering.rubles + trade.requesting.rubles
    const toPlayerRubleChange = trade.offering.rubles - trade.requesting.rubles

    // Apply ruble changes if any
    if (fromPlayerRubleChange !== 0) {
      applyPlayerUpdate(fromPlayer.id, { rubles: fromPlayer.rubles + fromPlayerRubleChange })
    }
    if (toPlayerRubleChange !== 0) {
      applyPlayerUpdate(toPlayer.id, { rubles: toPlayer.rubles + toPlayerRubleChange })
    }

    new Set(trade.offering.properties).forEach((propId) => {
      applyPropertyTransfer(propId, fromPlayer, toPlayer)
    })

    if (trade.offering.gulagCards > 0) {
      applyPlayerUpdate(fromPlayer.id, { hasFreeFromGulagCard: false })
      applyPlayerUpdate(toPlayer.id, { hasFreeFromGulagCard: true })
    }

    if (trade.offering.favours > 0) {
      const currentFromPlayer = readPlayer(fromPlayer.id) ?? fromPlayer
      const updatedFavours = releaseFavours(currentFromPlayer.owesFavourTo, toPlayer.id, trade.offering.favours)
      applyPlayerUpdate(fromPlayer.id, { owesFavourTo: updatedFavours })
    }

    // Transfer requesting properties
    new Set(trade.requesting.properties).forEach((propId) => {
      applyPropertyTransfer(propId, toPlayer, fromPlayer)
    })

    if (trade.requesting.gulagCards > 0) {
      applyPlayerUpdate(toPlayer.id, { hasFreeFromGulagCard: false })
      applyPlayerUpdate(fromPlayer.id, { hasFreeFromGulagCard: true })
    }

    if (trade.requesting.favours > 0) {
      const currentToPlayer = readPlayer(toPlayer.id) ?? toPlayer
      const updatedFavours = releaseFavours(currentToPlayer.owesFavourTo, fromPlayer.id, trade.requesting.favours)
      applyPlayerUpdate(toPlayer.id, { owesFavourTo: updatedFavours })
    }

    // Commit every accumulated player/property change plus the trade-offer
    // removal in a single write.
    set((current) => ({
      players: playerPatches.size > 0
        ? current.players.map((p) => playerPatches.get(p.id) ?? p)
        : current.players,
      properties: custodianPatches.size > 0
        ? current.properties.map((p) => custodianPatches.has(p.spaceId) ? { ...p, custodianId: custodianPatches.get(p.spaceId) ?? null } : p)
        : current.properties,
      activeTradeOffers: current.activeTradeOffers.filter((t) => t.id !== tradeId)
    }))

    get().addLogEntry({
      type: 'property',
      message: `${toPlayer.name} accepted trade from ${fromPlayer.name}`,
      playerId: toPlayer.id
    })
    return { accepted: true }
  },

  rejectTrade: (tradeId) => {
    const state = get()
    const trade = state.activeTradeOffers.find((t) => t.id === tradeId)
    if (trade == null) return

    const fromPlayer = state.players.find((p) => p.id === trade.fromPlayerId)
    const toPlayer = state.players.find((p) => p.id === trade.toPlayerId)

    // Mark trade as rejected and remove
    set((state) => ({
      activeTradeOffers: state.activeTradeOffers.filter((t) => t.id !== tradeId)
    }))

    if ((fromPlayer != null) && (toPlayer != null)) {
      get().addLogEntry({
        type: 'system',
        message: `${toPlayer.name} rejected trade from ${fromPlayer.name}`,
        playerId: toPlayer.id
      })
    }
  }
})
