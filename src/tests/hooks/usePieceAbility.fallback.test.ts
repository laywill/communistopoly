// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect } from 'vitest'
import { renderHook } from '@testing-library/react'
import { usePieceAbility } from '../../hooks/usePieceAbility'
import { createTestPlayer } from '../helpers/gameStateHelpers'
import type { PieceType } from '../../types/game'

describe('usePieceAbility fallbacks', () => {
  it('returns a null ability status for a piece outside the known set (e.g. a stale save)', () => {
    const player = createTestPlayer({ piece: 'samovar' as PieceType })
    const { result } = renderHook(() => usePieceAbility(player))

    expect(result.current.abilityStatus).toBeNull()
    expect('piece' in result.current ? result.current.piece : undefined).toBe('samovar')
  })
})
