// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { useGameStore } from '../../../store/gameStore'

const SAVE_KEY = 'communistopoly-save'

function setUpGameInPlay () {
  useGameStore.getState().initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'tank', isStalin: false }
  ])
  useGameStore.setState({ gamePhase: 'playing' })
}

describe('gameStore - offering a saved game on load (#324)', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
  })

  describe('offerResumeOnLoad', () => {
    it('sends a game in play to the welcome screen and keeps the game', () => {
      setUpGameInPlay()

      useGameStore.getState().offerResumeOnLoad()

      const state = useGameStore.getState()
      expect(state.gamePhase).toBe('welcome')
      expect(state.players).toHaveLength(3)
    })

    it('leaves a finished game on its end screen', () => {
      setUpGameInPlay()
      useGameStore.getState().endGame('unanimous', null)

      useGameStore.getState().offerResumeOnLoad()

      expect(useGameStore.getState().gamePhase).toBe('ended')
    })

    it('leaves the setup screen alone', () => {
      useGameStore.getState().startNewGame()

      useGameStore.getState().offerResumeOnLoad()

      expect(useGameStore.getState().gamePhase).toBe('setup')
    })

    it('does nothing to a playing phase that has no players', () => {
      useGameStore.setState({ gamePhase: 'playing', players: [] })

      useGameStore.getState().offerResumeOnLoad()

      expect(useGameStore.getState().gamePhase).toBe('playing')
    })
  })

  describe('rehydrating from localStorage', () => {
    it('opens a saved game in play on the welcome screen, after recovering a stuck turn', async () => {
      setUpGameInPlay()
      useGameStore.setState({ turnPhase: 'resolving', pendingAction: null })
      const saved = localStorage.getItem(SAVE_KEY)
      expect(saved).not.toBeNull()

      // Simulate a fresh page load: in-memory state is gone, the save remains
      useGameStore.setState({ gamePhase: 'welcome', players: [], turnPhase: 'pre-roll' })
      localStorage.setItem(SAVE_KEY, saved ?? '')
      await useGameStore.persist.rehydrate()

      const state = useGameStore.getState()
      expect(state.gamePhase).toBe('welcome')
      expect(state.players).toHaveLength(3)
      expect(state.turnPhase).toBe('post-turn')
      expect(state.gameLog.some((entry) => entry.message === 'Turn recovered after page reload')).toBe(true)
    })

    it('still offers the saved game after a second reload', async () => {
      setUpGameInPlay()
      const saved = localStorage.getItem(SAVE_KEY)

      useGameStore.setState({ gamePhase: 'welcome', players: [] })
      localStorage.setItem(SAVE_KEY, saved ?? '')
      await useGameStore.persist.rehydrate()

      // The move to welcome is itself saved, along with the game
      const resaved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as {
        state: { gamePhase: string, players: unknown[] }
      }
      expect(resaved.state.gamePhase).toBe('welcome')
      expect(resaved.state.players).toHaveLength(3)

      // Reload again without pressing CONTINUE GAME
      const second = localStorage.getItem(SAVE_KEY)
      useGameStore.setState({ gamePhase: 'setup', players: [] })
      localStorage.setItem(SAVE_KEY, second ?? '')
      await useGameStore.persist.rehydrate()

      const state = useGameStore.getState()
      expect(state.gamePhase).toBe('welcome')
      expect(state.players).toHaveLength(3)
    })

    it('opens a saved finished game on its end screen', async () => {
      setUpGameInPlay()
      useGameStore.getState().endGame('unanimous', null)
      const saved = localStorage.getItem(SAVE_KEY)

      useGameStore.setState({ gamePhase: 'welcome', players: [] })
      localStorage.setItem(SAVE_KEY, saved ?? '')
      await useGameStore.persist.rehydrate()

      expect(useGameStore.getState().gamePhase).toBe('ended')
    })
  })
})
