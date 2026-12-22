// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect } from 'vitest'
import { getRankDiscount, canImproveProperty } from '../../utils/propertyUtils'
import { getAbilityStatusText } from '../../utils/pieceAbilityUtils'
import { createTestPlayer, createTestProperty } from '../helpers/gameStateHelpers'
import type { PartyRank, PieceType } from '../../types/game'

// These tests cover the defensive fallbacks for values outside the declared
// unions, which can only arrive at runtime (for example from a stale or
// hand-edited persisted save).

describe('propertyUtils fallbacks', () => {
  it('getRankDiscount gives no discount for an unrecognised rank', () => {
    expect(getRankDiscount('tsar' as PartyRank)).toBe(0)
  })

  it('canImproveProperty rejects a space that has no colour group', () => {
    // Space 4 is a tax space, so it has no property group
    const properties = [createTestProperty(4, { custodianId: 'player-1' })]

    expect(canImproveProperty(4, 'player-1', properties)).toEqual({
      canImprove: false,
      reason: 'Invalid property'
    })
  })
})

describe('pieceAbilityUtils fallbacks', () => {
  it('getAbilityStatusText reports no abilities for an unrecognised piece', () => {
    const player = createTestPlayer({ piece: 'samovar' as PieceType })
    expect(getAbilityStatusText(player)).toBe('No special abilities')
  })
})

