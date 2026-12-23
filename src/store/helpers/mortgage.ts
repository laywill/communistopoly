// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { MORTGAGE_INTEREST_PERCENT, MORTGAGE_VALUE_RATIO } from '../constants'

/** What the State pays a Custodian for mortgaging a property: half its base cost. */
export function getMortgageValue (baseCost: number): number {
  return Math.floor(baseCost * MORTGAGE_VALUE_RATIO)
}

/**
 * What it costs to unmortgage a property: the mortgage value plus 10% interest
 * to the State, i.e. 110% of the mortgage value (#357). Worked in whole
 * percentages so floating point can't round a figure down by a ruble.
 */
export function getUnmortgageCost (baseCost: number): number {
  const mortgageValue = getMortgageValue(baseCost)
  return mortgageValue + Math.floor((mortgageValue * MORTGAGE_INTEREST_PERCENT) / 100)
}
