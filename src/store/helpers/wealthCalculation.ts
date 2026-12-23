// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import type { Player, Property } from '../../types/game'
import { getSpaceById } from '../../data/spaces'
import { IMPROVEMENT_VALUE } from '../constants'
import { getMortgageValue } from './mortgage'

export function calculateTotalWealth (player: Player, properties: Property[]): number {
  let total = player.rubles

  // Add property values (mortgaged properties at their mortgage value)
  player.properties.forEach(propId => {
    const property = properties.find(p => p.spaceId === parseInt(propId))
    if (property != null) {
      const space = getSpaceById(property.spaceId)
      const baseValue = space?.baseCost ?? 0
      const propertyValue = property.mortgaged ? getMortgageValue(baseValue) : baseValue
      total += propertyValue

      // Add improvement values
      total += property.collectivizationLevel * IMPROVEMENT_VALUE
    }
  })

  // Subtract debts
  if (player.debt != null) {
    total -= player.debt.amount
  }

  return total
}
