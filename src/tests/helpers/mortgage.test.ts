// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect } from 'vitest'
import { getMortgageValue, getUnmortgageCost } from '../../store/helpers/mortgage'

describe('mortgage helpers (#357)', () => {
  it('values a mortgage at half the base cost, rounded down', () => {
    expect(getMortgageValue(200)).toBe(100)
    expect(getMortgageValue(60)).toBe(30)
    expect(getMortgageValue(75)).toBe(37)
  })

  it('charges 110% of the mortgage value to unmortgage, as in the rules example', () => {
    // Rules: "A property worth 200₽ mortgages for 100₽. To unmortgage costs 110₽"
    expect(getUnmortgageCost(200)).toBe(110)
  })

  it('rounds the interest down to whole rubles', () => {
    expect(getUnmortgageCost(60)).toBe(33) // ₽30 + ₽3
    expect(getUnmortgageCost(100)).toBe(55) // ₽50 + ₽5, not ₽54 from 50 * 1.1
    expect(getUnmortgageCost(350)).toBe(192) // ₽175 + ₽17
  })

  it('costs nothing for a space with no base cost', () => {
    expect(getMortgageValue(0)).toBe(0)
    expect(getUnmortgageCost(0)).toBe(0)
  })
})
