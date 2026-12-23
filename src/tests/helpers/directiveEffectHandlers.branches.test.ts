// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { useGameStore } from '../../store/gameStore'
import { applyDirectiveEffectHandler } from '../../store/helpers/directiveEffectHandlers'
import type { CustomHandlerType, DirectiveEffect } from '../../data/partyDirectiveCards'
import type { Player } from '../../types/game'

const apply = (effect: DirectiveEffect, playerId: string): void => {
  applyDirectiveEffectHandler(
    effect,
    playerId,
    () => useGameStore.getState(),
    (partial) => { useGameStore.setState(partial) }
  )
}

const getPlayer = (id: string): Player => {
  const player = useGameStore.getState().players.find(p => p.id === id)
  if (player == null) throw new Error(`No player ${id}`)
  return player
}

const patchPlayer = (id: string, updates: Partial<Player>): void => {
  useGameStore.setState(state => ({
    players: state.players.map(p => p.id === id ? { ...p, ...updates } : p)
  }))
}

describe('applyDirectiveEffectHandler - branch coverage', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    useGameStore.getState().initializePlayers([
      { name: 'Ivan', piece: 'breadLoaf', isStalin: false },
      { name: 'Olga', piece: 'hammer', isStalin: false },
      { name: 'Pavel', piece: 'sickle', isStalin: false },
      { name: 'Stalin', piece: null, isStalin: true }
    ])
    useGameStore.setState({ turnPhase: 'resolving', pendingAction: { type: 'draw-party-directive' } })
  })

  it('does nothing at all for an unknown player', () => {
    const before = useGameStore.getState()

    apply({ type: 'money', amount: 100 }, 'ghost')

    const after = useGameStore.getState()
    expect(after.players).toBe(before.players)
    expect(after.turnPhase).toBe('resolving')
    expect(after.pendingAction).toEqual({ type: 'draw-party-directive' })
  })

  describe('effects missing their parameter fall through to post-turn cleanup', () => {
    const cases: [string, DirectiveEffect][] = [
      ['move without a destination', { type: 'move' }],
      ['moveRelative without a spaces count', { type: 'moveRelative' }],
      ['money without an amount', { type: 'money' }],
      ['collectFromAll without an amount', { type: 'collectFromAll' }],
      ['payToAll without an amount', { type: 'payToAll' }]
    ]

    it.each(cases)('%s', (_label, effect) => {
      const before = useGameStore.getState()

      apply(effect, 'player-0')

      const after = useGameStore.getState()
      expect(after.players.map(p => [p.position, p.rubles])).toEqual(
        before.players.map(p => [p.position, p.rubles])
      )
      expect(after.stateTreasury).toBe(before.stateTreasury)
      expect(after.pendingAction).toBeNull()
      expect(after.turnPhase).toBe('post-turn')
    })
  })

  it('rankChange down demotes the player', () => {
    patchPlayer('player-1', { rank: 'commissar' })

    apply({ type: 'rankChange', direction: 'down' }, 'player-1')

    expect(getPlayer('player-1').rank).toBe('partyMember')
    expect(useGameStore.getState().turnPhase).toBe('post-turn')
  })

  it('collectFromAll caps a Bread Loaf recipient at the wealth limit and donates the excess', () => {
    patchPlayer('player-0', { rubles: 950 })
    const treasuryBefore = useGameStore.getState().stateTreasury

    apply({ type: 'collectFromAll', amount: 50 }, 'player-0')

    // First payment lands exactly on the cap (no donation); the second pushes
    // the total to 1050 and the excess 50 goes to the State.
    expect(getPlayer('player-0').rubles).toBe(1000)
    expect(getPlayer('player-1').rubles).toBe(1450)
    expect(getPlayer('player-2').rubles).toBe(1450)
    expect(useGameStore.getState().stateTreasury).toBe(treasuryBefore + 50)
    const donations = useGameStore.getState().gameLog.filter(e => e.message.includes('forces donation'))
    expect(donations).toHaveLength(1)
    expect(donations[0].message).toContain('₽50')
  })

  it('advanceToNearestRailway moves the player but charges nothing if the railway has no property record', () => {
    patchPlayer('player-2', { position: 7 })
    useGameStore.setState(state => ({ properties: state.properties.filter(p => p.spaceId !== 15) }))

    apply({ type: 'custom', handler: 'advanceToNearestRailway' }, 'player-2')

    const state = useGameStore.getState()
    expect(getPlayer('player-2').position).toBe(15)
    expect(getPlayer('player-2').rubles).toBe(1500)
    expect(state.pendingAction).toBeNull()
    expect(state.turnPhase).toBe('post-turn')
  })

  it('triggerAnonymousTribunal does nothing beyond cleanup when there is no Stalin', () => {
    useGameStore.setState(state => ({ players: state.players.filter(p => !p.isStalin) }))

    apply({ type: 'custom', handler: 'triggerAnonymousTribunal' }, 'player-1')

    const state = useGameStore.getState()
    expect(state.activeTribunal).toBeNull()
    expect(state.turnPhase).toBe('post-turn')
  })

  it('logs a direct "do not pass STOY" move between off-board positions as Unknown', () => {
    patchPlayer('player-0', { position: 99 })

    apply({ type: 'move', destination: 98, doNotPassStoy: true }, 'player-0')

    expect(useGameStore.getState().gameLog.some(
      e => e.type === 'movement' && e.message === 'Ivan moved from Unknown to Unknown'
    )).toBe(true)
  })

  it.each<[string, DirectiveEffect]>([
    ['collectFromAll', { type: 'collectFromAll', amount: 50 }],
    ['payToAll', { type: 'payToAll', amount: 50 }]
  ])('%s changes nothing when the players have vanished by the time the payment commits', (_label, effect) => {
    const updates: unknown[] = []

    applyDirectiveEffectHandler(
      effect,
      'player-0',
      () => useGameStore.getState(),
      (partial) => {
        if (typeof partial === 'function') {
          updates.push(partial({ ...useGameStore.getState(), players: [] }))
        }
      }
    )

    expect(updates.length).toBeGreaterThan(0)
    expect(updates.every(u => JSON.stringify(u) === '{}')).toBe(true)
  })

  it('logs a custom effect that declares no handler', () => {
    apply({ type: 'custom' }, 'player-1')

    const state = useGameStore.getState()
    expect(state.gameLog.some(e => e.message === 'Custom effect: unknown - requires special handling')).toBe(true)
    expect(state.turnPhase).toBe('post-turn')
  })

  it('throws for an unrecognised custom handler name', () => {
    expect(() => {
      apply({ type: 'custom', handler: 'summonTrotsky' as CustomHandlerType }, 'player-1')
    }).toThrow('Unhandled custom directive handler: summonTrotsky')
  })
})
