// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { useGameStore } from '../../../store/gameStore'
import { PARTY_DIRECTIVE_CARDS } from '../../../data/partyDirectiveCards'
import type { TestQuestion } from '../../../data/communistTestQuestions'
import type { Player } from '../../../types/game'

const makeQuestion = (overrides: Partial<TestQuestion> = {}): TestQuestion => ({
  id: 'branch-test-q',
  difficulty: 'medium',
  question: 'Who led the October Revolution?',
  answer: 'Lenin',
  acceptableAnswers: ['lenin'],
  reward: 100,
  penalty: 50,
  ...overrides
})

const breadLoaf = (): Player => {
  const player = useGameStore.getState().players.find(p => p.id === 'player-0')
  if (player == null) throw new Error('Bread Loaf player missing')
  return player
}

const setBreadLoafRubles = (rubles: number): void => {
  useGameStore.setState(state => ({
    players: state.players.map(p => p.id === 'player-0' ? { ...p, rubles } : p)
  }))
}

const donationLogs = (): string[] =>
  useGameStore.getState().gameLog
    .filter(e => e.message.includes('forces donation'))
    .map(e => e.message)

describe('cardSlice - branch coverage', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    useGameStore.getState().initializePlayers([
      { name: 'Ivan', piece: 'breadLoaf', isStalin: false },
      { name: 'Olga', piece: 'hammer', isStalin: false },
      { name: 'Stalin', piece: null, isStalin: true }
    ])
    useGameStore.setState({ currentPlayerIndex: 0 })
  })

  describe('drawPartyDirective()', () => {
    it('falls back to the first card, leaving the deck untouched, when the top card id is unknown', () => {
      useGameStore.setState({ partyDirectiveDeck: ['pd-does-not-exist', 'pd-2'], partyDirectiveDiscard: [] })

      const card = useGameStore.getState().drawPartyDirective()

      expect(card).toBe(PARTY_DIRECTIVE_CARDS[0])
      const state = useGameStore.getState()
      expect(state.partyDirectiveDeck).toEqual(['pd-does-not-exist', 'pd-2'])
      expect(state.partyDirectiveDiscard).toEqual([])
    })
  })

  describe('answerCommunistTest() - Bread Loaf wealth cap on a correct answer', () => {
    it('caps the reward at the wealth limit and donates the excess', () => {
      setBreadLoafRubles(950)
      const treasuryBefore = useGameStore.getState().stateTreasury

      useGameStore.getState().answerCommunistTest(makeQuestion({ reward: 100 }), 'Lenin', 'player-1')

      expect(breadLoaf().rubles).toBe(1000)
      expect(breadLoaf().correctTestAnswers).toBe(1)
      // +50 donated excess, -100 reward paid out
      expect(useGameStore.getState().stateTreasury).toBe(treasuryBefore + 50 - 100)
      expect(donationLogs()).toHaveLength(1)
      expect(donationLogs()[0]).toContain('₽50')
    })

    it('pays a reward that stays under the cap in full', () => {
      setBreadLoafRubles(500)

      useGameStore.getState().answerCommunistTest(makeQuestion({ reward: 100 }), 'Lenin', 'player-1')

      expect(breadLoaf().rubles).toBe(600)
      expect(donationLogs()).toHaveLength(0)
    })

    it('leaves rubles alone for a zero-reward question', () => {
      setBreadLoafRubles(1000)
      const treasuryBefore = useGameStore.getState().stateTreasury

      useGameStore.getState().answerCommunistTest(makeQuestion({ reward: 0 }), 'Lenin', 'player-1')

      expect(breadLoaf().rubles).toBe(1000)
      expect(breadLoaf().correctTestAnswers).toBe(1)
      expect(useGameStore.getState().stateTreasury).toBe(treasuryBefore)
      expect(donationLogs()).toHaveLength(0)
    })
  })

  describe('answerCommunistTest() - Bread Loaf wealth cap on a wrong answer', () => {
    it('still enforces the cap when the player was already above it before the penalty', () => {
      setBreadLoafRubles(1200)
      const treasuryBefore = useGameStore.getState().stateTreasury

      useGameStore.getState().answerCommunistTest(makeQuestion({ penalty: 50 }), 'Trotsky', 'player-1')

      // 1200 - 50 = 1150, capped to 1000 with 150 donated, plus the 50 penalty
      expect(breadLoaf().rubles).toBe(1000)
      expect(breadLoaf().consecutiveFailedTests).toBe(1)
      expect(useGameStore.getState().stateTreasury).toBe(treasuryBefore + 150 + 50)
      expect(donationLogs()[0]).toContain('₽150')
    })

    it('deducts a penalty normally when under the cap', () => {
      setBreadLoafRubles(500)

      useGameStore.getState().answerCommunistTest(makeQuestion({ penalty: 50 }), 'Trotsky', 'player-1')

      expect(breadLoaf().rubles).toBe(450)
      expect(donationLogs()).toHaveLength(0)
    })

    it('leaves rubles alone for a zero-penalty question', () => {
      setBreadLoafRubles(700)

      useGameStore.getState().answerCommunistTest(makeQuestion({ penalty: 0 }), 'Trotsky', 'player-1')

      expect(breadLoaf().rubles).toBe(700)
      expect(breadLoaf().consecutiveFailedTests).toBe(1)
    })
  })
})
