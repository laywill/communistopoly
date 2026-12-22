// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useStrandedTurn, STRANDED_TURN_DELAY_MS } from '../../hooks/useStrandedTurn'
import { useGameStore } from '../../store/gameStore'

describe('useStrandedTurn', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useGameStore.getState().resetGame()
    useGameStore.setState({ gamePhase: 'playing', turnPhase: 'pre-roll', pendingAction: null })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('is false during a normal turn phase', () => {
    const { result } = renderHook(() => useStrandedTurn())
    act(() => { vi.advanceTimersByTime(STRANDED_TURN_DELAY_MS * 2) })
    expect(result.current).toBe(false)
  })

  it('is false while a pending action is still being resolved', () => {
    useGameStore.setState({ turnPhase: 'resolving', pendingAction: { type: 'tax-payment' } })
    const { result } = renderHook(() => useStrandedTurn())
    act(() => { vi.advanceTimersByTime(STRANDED_TURN_DELAY_MS * 2) })
    expect(result.current).toBe(false)
  })

  it('becomes true only after the delay when resolving with nothing pending', () => {
    useGameStore.setState({ turnPhase: 'resolving', pendingAction: null })
    const { result } = renderHook(() => useStrandedTurn())

    act(() => { vi.advanceTimersByTime(STRANDED_TURN_DELAY_MS - 1) })
    expect(result.current).toBe(false)

    act(() => { vi.advanceTimersByTime(1) })
    expect(result.current).toBe(true)
  })

  it('flags a Gulag prisoner left at pre-roll with nothing to resolve', () => {
    useGameStore.getState().initializePlayers([
      { name: 'Ann', piece: 'hammer', isStalin: false },
      { name: 'Ben', piece: 'sickle', isStalin: false }
    ])
    const prisoner = useGameStore.getState().players[0]
    useGameStore.getState().updatePlayer(prisoner.id, { inGulag: true })
    useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 0, turnPhase: 'pre-roll', pendingAction: null })

    const { result } = renderHook(() => useStrandedTurn())
    act(() => { vi.advanceTimersByTime(STRANDED_TURN_DELAY_MS) })

    expect(result.current).toBe(true)
  })

  it('flags a Gulag prisoner left in the moving phase, who has no Finish Moving button', () => {
    useGameStore.getState().initializePlayers([
      { name: 'Ann', piece: 'hammer', isStalin: false },
      { name: 'Ben', piece: 'sickle', isStalin: false }
    ])
    const prisoner = useGameStore.getState().players[0]
    useGameStore.getState().updatePlayer(prisoner.id, { inGulag: true })
    useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 0, turnPhase: 'moving', pendingAction: null })

    const { result } = renderHook(() => useStrandedTurn())
    act(() => { vi.advanceTimersByTime(STRANDED_TURN_DELAY_MS) })

    expect(result.current).toBe(true)
  })

  it('does not flag a free player at pre-roll, who has the Roll button', () => {
    useGameStore.getState().initializePlayers([
      { name: 'Ann', piece: 'hammer', isStalin: false },
      { name: 'Ben', piece: 'sickle', isStalin: false }
    ])
    useGameStore.setState({ gamePhase: 'playing', currentPlayerIndex: 0, turnPhase: 'pre-roll', pendingAction: null })

    const { result } = renderHook(() => useStrandedTurn())
    act(() => { vi.advanceTimersByTime(STRANDED_TURN_DELAY_MS * 2) })

    expect(result.current).toBe(false)
  })

  it('resets once the turn moves on', () => {
    useGameStore.setState({ turnPhase: 'resolving', pendingAction: null })
    const { result } = renderHook(() => useStrandedTurn())
    act(() => { vi.advanceTimersByTime(STRANDED_TURN_DELAY_MS) })
    expect(result.current).toBe(true)

    act(() => { useGameStore.setState({ turnPhase: 'post-turn' }) })
    expect(result.current).toBe(false)
  })
})
