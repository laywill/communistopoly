// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { StateCreator } from 'zustand'
import type { GameStore } from '../types/storeTypes'
import type { GamePhase, Player, PlayerStatistics } from '../../types/game'
import { shuffleDirectiveDeck } from '../../data/partyDirectiveCards'
import { initializePlayerStats } from '../helpers/playerStats'
import { STARTING_RUBLES } from '../constants'
import { initialGamePhaseState, combinedInitialState } from '../initialState'

// Slice state interface
export interface GamePhaseSliceState {
  gamePhase: GamePhase
}

// Slice actions interface
export interface GamePhaseSliceActions {
  setGamePhase: (phase: GamePhase) => void
  startNewGame: () => void
  resetGame: () => void
  initializePlayers: (playerSetups: { name: string, piece: Player['piece'], isStalin: boolean }[]) => void
  recoverStuckTurnPhase: () => void
  offerResumeOnLoad: () => void
}

// Combined slice type
export type GamePhaseSlice = GamePhaseSliceState & GamePhaseSliceActions

// Re-export the shared initial state for this slice. The value itself is
// defined in `../initialState` (see that file for why), not here, so that
// `combinedInitialState` — also defined there — doesn't have to import a
// value back from this file, which would create a module cycle.
export { initialGamePhaseState }

// Slice creator with full typing
export const createGamePhaseSlice: StateCreator<
  GameStore,  // Full store type for get() access
  [],         // Middleware tuple (empty)
  [],         // Middleware tuple (empty)
  GamePhaseSlice    // This slice's return type
> = (set, get) => ({
  // Spread initial state
  ...initialGamePhaseState,

  // Simple game phase setter
  setGamePhase: (phase) => { set({ gamePhase: phase }) },

  // Reset to setup phase for a new game, preserving all initial state
  startNewGame: () => { set({ ...combinedInitialState, gamePhase: 'setup' }) },

  // Reset to welcome phase and clear persisted save data
  resetGame: () => {
    // Clear localStorage save
    localStorage.removeItem('communistopoly-save')

    // Reset all state to initial values
    set({
      ...combinedInitialState,
      gamePhase: 'welcome'
    })
  },

  // Initialise players with correct default values, state treasury, and statistics
  initializePlayers: (playerSetups) => {
    const players: Player[] = playerSetups.map((setup, index: number) => ({
      id: `player-${String(index)}`,
      name: setup.name,
      piece: setup.piece,
      rank: setup.piece === 'redStar' ? 'partyMember' : 'proletariat',
      rubles: STARTING_RUBLES,
      position: 0,
      properties: [],
      inGulag: false,
      gulagTurns: 0,
      isEliminated: false,
      isStalin: setup.isStalin,
      correctTestAnswers: 0,
      consecutiveFailedTests: 0,
      underSuspicion: false,
      skipNextTurn: false,
      usedRailwayGulagPower: false,
      vouchingFor: null,
      vouchedByRound: null,
      debt: null,
      debtCreatedAtRound: null,
      hasUsedTankGulagImmunity: false,
      tankRequisitionUsedThisLap: false,
      lapsCompleted: 0,
      hasUsedSickleHarvest: false,
      sickleMotherlandForgotten: false,
      hasUsedLeninSpeech: false,
      hasUsedIronCurtainDisappear: false,
      hasFreeFromGulagCard: false,
      vodkaUseCount: 0,
      ironCurtainClaimedRubles: STARTING_RUBLES, // Start with initial amount claimed
      owesFavourTo: [],
      hasUsedSiberianCampsGulag: false,
      kgbTestPreviewsUsedThisRound: 0,
      hasUsedMinistryTruthRewrite: false,
      hasUsedPravdaPressRevote: false
    }))

    const stalinPlayer = players.find(p => p.isStalin)
    const nonStalinPlayers = players.filter(p => !p.isStalin)

    // Calculate state treasury based on player count
    const playerCount = nonStalinPlayers.length
    const stateTreasury = playerCount * STARTING_RUBLES // Starting treasury

    // Initialise player statistics for non-Stalin players
    const playerStats: Record<string, PlayerStatistics> = {}
    players.forEach(player => {
      if (!player.isStalin) {
        playerStats[player.id] = initializePlayerStats()
      }
    })

    const firstNonStalinIndex = players.findIndex(p => !p.isStalin)
    set({
      players,
      stalinPlayerId: stalinPlayer?.id ?? null,
      currentPlayerIndex: firstNonStalinIndex >= 0 ? firstNonStalinIndex : 0,
      stateTreasury,
      partyDirectiveDeck: shuffleDirectiveDeck().map(card => card.id),
      partyDirectiveDiscard: [],
      communistTestUsedQuestions: [],
      gameStatistics: {
        gameStartTime: new Date(),
        totalTurns: 0,
        playerStats,
        totalDenouncements: 0,
        totalTribunals: 0,
        totalGulagSentences: 0,
        stateTreasuryPeak: stateTreasury
      }
    })

    // Initialise properties via propertySlice
    get().initializeProperties()
  },

  // Recover from intermediate turn phases that become unrecoverable after a
  // page refresh. The persist middleware saves turnPhase but NOT pendingAction,
  // so if the browser reloads while a modal is open (turnPhase 'resolving',
  // 'moving', or 'rolling'), the pending action is lost and no UI buttons
  // appear. This function resets the turn to 'post-turn' so the player can
  // continue via End Turn.
  recoverStuckTurnPhase: () => {
    const state = get()
    if (state.gamePhase !== 'playing') return

    const stuckPhases = ['rolling', 'moving', 'resolving'] as const
    const isStuck = (stuckPhases as readonly string[]).includes(state.turnPhase)

    if (isStuck && state.pendingAction == null) {
      set({ turnPhase: 'post-turn', hasRolled: true })

      get().addLogEntry({
        type: 'system',
        message: 'Turn recovered after page reload'
      })
    }
  },

  // After a page load, send a saved game that is still in play to the welcome
  // screen, so the players choose CONTINUE GAME or NEW GAME rather than being
  // dropped straight back onto the board. A finished game still reopens on its
  // end screen, as there is nothing to continue.
  offerResumeOnLoad: () => {
    const state = get()
    if (state.gamePhase === 'playing' && state.players.length > 0) {
      set({ gamePhase: 'welcome' })
    }
  }
})
