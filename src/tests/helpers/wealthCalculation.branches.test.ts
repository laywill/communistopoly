// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect } from 'vitest'
import { calculateTotalWealth } from '../../store/helpers/wealthCalculation'
import { createTestPlayer, createTestProperty } from './gameStateHelpers'

describe('calculateTotalWealth - branch coverage', () => {
  it('values a property on an unknown space at zero but still counts its improvements', () => {
    const player = createTestPlayer({ rubles: 300, properties: ['99'] })
    const properties = [createTestProperty(99, { custodianId: player.id, collectivizationLevel: 2 })]

    // 300 rubles + 0 base value + 2 improvements x 50
    expect(calculateTotalWealth(player, properties)).toBe(400)
  })

  it('ignores a listed property that has no property record', () => {
    const player = createTestPlayer({ rubles: 300, properties: ['6'] })

    expect(calculateTotalWealth(player, [])).toBe(300)
  })
})
