// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect } from 'vitest'
import { PIECES, getPieceByType, getAvailablePieces } from '../../data/pieces'
import { PROPERTY_COLORS, COLLECTIVIZATION_COST, PEOPLES_PALACE_COST } from '../../data/constants'
import { PROPERTY_GROUPS } from '../../data/properties'
import type { PieceType, PropertyGroup } from '../../types/game'

describe('data/pieces', () => {
  it('defines eight distinct pieces with complete descriptive text', () => {
    expect(PIECES).toHaveLength(8)
    expect(new Set(PIECES.map(p => p.type)).size).toBe(8)
    PIECES.forEach(piece => {
      expect(piece.name.length).toBeGreaterThan(0)
      expect(piece.icon.length).toBeGreaterThan(0)
      expect(piece.description.length).toBeGreaterThan(0)
      expect(piece.shortAbility.length).toBeGreaterThan(0)
      expect(piece.fullAbility.length).toBeGreaterThan(piece.shortAbility.length)
    })
  })

  describe('getPieceByType()', () => {
    it('returns the matching piece', () => {
      const tank = getPieceByType('tank')
      expect(tank?.name).toBe('The Tank')
      expect(tank?.type).toBe('tank')
    })

    it('returns undefined for an unknown piece type', () => {
      expect(getPieceByType('trotsky' as PieceType)).toBeUndefined()
    })
  })

  describe('getAvailablePieces()', () => {
    it('returns every piece when none are used', () => {
      expect(getAvailablePieces([])).toHaveLength(PIECES.length)
    })

    it('excludes used pieces and ignores null entries (Stalin)', () => {
      const available = getAvailablePieces(['hammer', null, 'sickle'])
      expect(available).toHaveLength(PIECES.length - 2)
      expect(available.map(p => p.type)).not.toContain('hammer')
      expect(available.map(p => p.type)).not.toContain('sickle')
      expect(available.map(p => p.type)).toContain('tank')
    })

    it('returns an empty list when every piece is taken', () => {
      expect(getAvailablePieces(PIECES.map(p => p.type))).toEqual([])
    })
  })
})

describe('data/constants', () => {
  it('defines a colour scheme for every property group', () => {
    const groups = Object.keys(PROPERTY_GROUPS) as PropertyGroup[]
    groups.forEach(group => {
      const colours = PROPERTY_COLORS[group]
      expect(colours.background).toMatch(/^#[0-9A-F]{6}$/i)
      expect(colours.border).toMatch(/^#[0-9A-F]{6}$/i)
      expect(colours.text).toMatch(/^#[0-9A-F]{6}$/i)
    })
  })

  it('prices a People\'s Palace above a single collectivisation level', () => {
    expect(COLLECTIVIZATION_COST).toBe(100)
    expect(PEOPLES_PALACE_COST).toBe(200)
    expect(PEOPLES_PALACE_COST).toBeGreaterThan(COLLECTIVIZATION_COST)
  })
})
