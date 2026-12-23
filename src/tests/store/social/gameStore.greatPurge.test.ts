// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { useGameStore } from '../../../store/gameStore'

describe('gameStore - Great Purge', () => {
  const setupPlayers = () => {
    const { initializePlayers } = useGameStore.getState()
    initializePlayers([
      { name: 'Player 1', piece: 'sickle', isStalin: false },
      { name: 'Player 2', piece: 'redStar', isStalin: false },
      { name: 'Player 3', piece: 'breadLoaf', isStalin: false },
      { name: 'Player 4', piece: 'ironCurtain', isStalin: false }
    ])
  }

  beforeEach(() => {
    useGameStore.getState().resetGame()
    setupPlayers()
  })

  describe('initiateGreatPurge()', () => {
    it('should initiate Great Purge with correct state', () => {
      const { initiateGreatPurge } = useGameStore.getState()

      initiateGreatPurge()

      const state = useGameStore.getState()
      expect(state.greatPurgeUsed).toBe(true)
      expect(state.activeGreatPurge).not.toBeNull()
      expect(state.activeGreatPurge?.isActive).toBe(true)
      expect(state.activeGreatPurge?.votes).toEqual({})
      expect(state.activeGreatPurge?.timestamp).toBeInstanceOf(Date)
    })

    it('should add log entry when Great Purge is initiated', () => {
      const { initiateGreatPurge } = useGameStore.getState()
      const initialLogLength = useGameStore.getState().gameLog.length

      initiateGreatPurge()

      const logs = useGameStore.getState().gameLog
      expect(logs.length).toBe(initialLogLength + 1)
      expect(logs[logs.length - 1].type).toBe('system')
      expect(logs[logs.length - 1].message).toContain('THE GREAT PURGE HAS BEGUN')
    })

    it('should not allow Great Purge to be used twice in one game', () => {
      const { initiateGreatPurge } = useGameStore.getState()

      // First use
      initiateGreatPurge()
      const firstState = useGameStore.getState()
      expect(firstState.activeGreatPurge).not.toBeNull()

      // Resolve the first Great Purge
      useGameStore.getState().resolveGreatPurge()

      // Try to use it again
      const initialLogLength = useGameStore.getState().gameLog.length
      initiateGreatPurge()

      const secondState = useGameStore.getState()
      expect(secondState.activeGreatPurge).toBeNull()
      expect(secondState.greatPurgeUsed).toBe(true)

      // Should add error log
      const logs = useGameStore.getState().gameLog
      expect(logs.length).toBe(initialLogLength + 1)
      expect(logs[logs.length - 1].message).toContain('already been used')
    })

    it('should set greatPurgeUsed flag to true', () => {
      const { initiateGreatPurge } = useGameStore.getState()

      expect(useGameStore.getState().greatPurgeUsed).toBe(false)

      initiateGreatPurge()

      expect(useGameStore.getState().greatPurgeUsed).toBe(true)
    })
  })

  describe('voteInGreatPurge()', () => {
    beforeEach(() => {
      // Always initiate Great Purge before voting tests
      useGameStore.getState().initiateGreatPurge()
    })

    it('should record vote from a player', () => {
      const { voteInGreatPurge, players } = useGameStore.getState()
      const voter = players[0]
      const target = players[1]

      voteInGreatPurge(voter.id, target.id)

      const state = useGameStore.getState()
      expect(state.activeGreatPurge?.votes[voter.id]).toBe(target.id)
    })

    it('should record votes from multiple players', () => {
      const { voteInGreatPurge, players } = useGameStore.getState()

      voteInGreatPurge(players[0].id, players[1].id)
      voteInGreatPurge(players[1].id, players[2].id)
      voteInGreatPurge(players[2].id, players[0].id)

      const state = useGameStore.getState()
      expect(state.activeGreatPurge?.votes[players[0].id]).toBe(players[1].id)
      expect(state.activeGreatPurge?.votes[players[1].id]).toBe(players[2].id)
      expect(state.activeGreatPurge?.votes[players[2].id]).toBe(players[0].id)
    })

    it('should allow player to change their vote', () => {
      const { voteInGreatPurge, players } = useGameStore.getState()
      const voter = players[0]
      const firstTarget = players[1]
      const secondTarget = players[2]

      voteInGreatPurge(voter.id, firstTarget.id)
      expect(useGameStore.getState().activeGreatPurge?.votes[voter.id]).toBe(firstTarget.id)

      voteInGreatPurge(voter.id, secondTarget.id)
      expect(useGameStore.getState().activeGreatPurge?.votes[voter.id]).toBe(secondTarget.id)
    })

    it('should not record vote if Great Purge is not active', () => {
      const { voteInGreatPurge, players, resolveGreatPurge } = useGameStore.getState()

      // Resolve the Great Purge to deactivate it
      resolveGreatPurge()

      voteInGreatPurge(players[0].id, players[1].id)

      const state = useGameStore.getState()
      expect(state.activeGreatPurge).toBeNull()
    })

    it('does not record a vote for oneself: players point at another player (#365)', () => {
      const { voteInGreatPurge, players } = useGameStore.getState()
      const player = players[0]

      voteInGreatPurge(player.id, player.id)

      const state = useGameStore.getState()
      expect(state.activeGreatPurge?.votes[player.id]).toBeUndefined()
    })

    it('keeps an earlier vote for another player when the voter then votes for themselves (#365)', () => {
      const { voteInGreatPurge, players } = useGameStore.getState()

      voteInGreatPurge(players[0].id, players[1].id)
      voteInGreatPurge(players[0].id, players[0].id)

      expect(useGameStore.getState().activeGreatPurge?.votes[players[0].id]).toBe(players[1].id)
    })
  })

  describe('resolveGreatPurge()', () => {
    beforeEach(() => {
      useGameStore.getState().initiateGreatPurge()
    })

    it('should send player with most votes to Gulag', () => {
      const { voteInGreatPurge, resolveGreatPurge, players } = useGameStore.getState()
      const target = players[0]

      // Three players vote for target, one votes elsewhere
      voteInGreatPurge(players[1].id, target.id)
      voteInGreatPurge(players[2].id, target.id)
      voteInGreatPurge(players[3].id, target.id)
      voteInGreatPurge(players[0].id, players[1].id)

      resolveGreatPurge()

      const state = useGameStore.getState()
      const targetPlayer = state.players.find(p => p.id === target.id)
      expect(targetPlayer?.inGulag).toBe(true)
    })

    it('should send multiple players to Gulag in case of tie', () => {
      const { voteInGreatPurge, resolveGreatPurge, players } = useGameStore.getState()

      // Two players each get 2 votes (tie)
      voteInGreatPurge(players[0].id, players[2].id)
      voteInGreatPurge(players[1].id, players[3].id)
      voteInGreatPurge(players[2].id, players[3].id)
      voteInGreatPurge(players[3].id, players[2].id)

      resolveGreatPurge()

      const state = useGameStore.getState()
      const player2 = state.players.find(p => p.id === players[2].id)
      const player3 = state.players.find(p => p.id === players[3].id)

      expect(player2?.inGulag).toBe(true)
      expect(player3?.inGulag).toBe(true)
    })

    it('should add log entry with target names and vote count', () => {
      const { voteInGreatPurge, resolveGreatPurge, players } = useGameStore.getState()
      const target = players[0]

      // Every other player votes for target
      voteInGreatPurge(players[1].id, target.id)
      voteInGreatPurge(players[2].id, target.id)
      voteInGreatPurge(players[3].id, target.id)

      const initialLogLength = useGameStore.getState().gameLog.length
      resolveGreatPurge()

      const logs = useGameStore.getState().gameLog
      expect(logs.length).toBeGreaterThan(initialLogLength)

      const purgeLog = logs.find(log => log.message.includes('Great Purge is complete'))
      expect(purgeLog).toBeDefined()
      expect(purgeLog?.message).toContain(target.name)
      expect(purgeLog?.message).toContain('received the most votes (3)')
    })

    it('should add log entry mentioning all tied players', () => {
      const { voteInGreatPurge, resolveGreatPurge, players } = useGameStore.getState()

      // Two players tied with 2 votes each
      voteInGreatPurge(players[0].id, players[2].id)
      voteInGreatPurge(players[1].id, players[3].id)
      voteInGreatPurge(players[2].id, players[3].id)
      voteInGreatPurge(players[3].id, players[2].id)

      resolveGreatPurge()

      const logs = useGameStore.getState().gameLog
      const purgeLog = logs.find(log => log.message.includes('Great Purge is complete'))

      expect(purgeLog).toBeDefined()
      expect(purgeLog?.message).toContain(players[2].name)
      expect(purgeLog?.message).toContain(players[3].name)
      expect(purgeLog?.message).toContain('received the most votes (2)')
    })

    it('should set activeGreatPurge to null after resolution', () => {
      const { voteInGreatPurge, resolveGreatPurge, players } = useGameStore.getState()

      voteInGreatPurge(players[0].id, players[1].id)

      expect(useGameStore.getState().activeGreatPurge).not.toBeNull()

      resolveGreatPurge()

      expect(useGameStore.getState().activeGreatPurge).toBeNull()
    })

    it('should not send player to Gulag if they are already in Gulag', () => {
      const { voteInGreatPurge, resolveGreatPurge, sendToGulag, players } = useGameStore.getState()
      const target = players[0]

      // Send target to Gulag first
      sendToGulag(target.id, 'denouncementGuilty')

      const initialGulagTurns = useGameStore.getState().players.find(p => p.id === target.id)?.gulagTurns

      // All players vote for target
      voteInGreatPurge(players[1].id, target.id)
      voteInGreatPurge(players[2].id, target.id)
      voteInGreatPurge(players[3].id, target.id)

      resolveGreatPurge()

      const finalGulagTurns = useGameStore.getState().players.find(p => p.id === target.id)?.gulagTurns

      // Gulag turns should not change (no duplicate sendToGulag call)
      expect(finalGulagTurns).toBe(initialGulagTurns)

      // Player should still be in Gulag
      const targetPlayer = useGameStore.getState().players.find(p => p.id === target.id)
      expect(targetPlayer?.inGulag).toBe(true)
    })

    it('should handle Great Purge with no votes', () => {
      const { resolveGreatPurge } = useGameStore.getState()

      // No votes cast
      resolveGreatPurge()

      const state = useGameStore.getState()
      expect(state.activeGreatPurge).toBeNull()

      // No players should be in Gulag from this
      const playersInGulag = state.players.filter(p => p.inGulag)
      expect(playersInGulag.length).toBe(0)
    })

    it('should handle Great Purge when activeGreatPurge is null', () => {
      const { resolveGreatPurge } = useGameStore.getState()

      // Resolve first time
      resolveGreatPurge()

      // Try to resolve again when already null
      resolveGreatPurge()

      // Should not error
      expect(useGameStore.getState().activeGreatPurge).toBeNull()
    })

    describe('completion log reports who was actually sent (#331)', () => {
      const purgeLog = (): string | undefined =>
        useGameStore.getState().gameLog.find(log => log.message.includes('Great Purge is complete'))?.message

      it('says the single target has been sent when they were jailed', () => {
        const { voteInGreatPurge, resolveGreatPurge, players } = useGameStore.getState()
        voteInGreatPurge(players[1].id, players[0].id)
        voteInGreatPurge(players[2].id, players[0].id)

        resolveGreatPurge()

        expect(purgeLog()).toBe('The Great Purge is complete. Player 1 received the most votes (2) and has been sent to the Gulag!')
      })

      it('says both tied targets have been sent when both were jailed', () => {
        const { voteInGreatPurge, resolveGreatPurge, players } = useGameStore.getState()
        voteInGreatPurge(players[0].id, players[2].id)
        voteInGreatPurge(players[1].id, players[3].id)

        resolveGreatPurge()

        expect(purgeLog()).toBe('The Great Purge is complete. Player 3 and Player 4 received the most votes (1) and have been sent to the Gulag!')
      })

      it('says nobody was sent when the target is already in the Gulag', () => {
        const { voteInGreatPurge, resolveGreatPurge, sendToGulag, players } = useGameStore.getState()
        sendToGulag(players[0].id, 'denouncementGuilty')
        voteInGreatPurge(players[1].id, players[0].id)

        resolveGreatPurge()

        expect(purgeLog()).toBe('The Great Purge is complete. Player 1 received the most votes (1), but nobody was sent to the Gulag.')
      })

      it('names only the tied target who was actually sent', () => {
        const { voteInGreatPurge, resolveGreatPurge, sendToGulag, players } = useGameStore.getState()
        sendToGulag(players[2].id, 'denouncementGuilty')
        voteInGreatPurge(players[0].id, players[2].id)
        voteInGreatPurge(players[1].id, players[3].id)

        resolveGreatPurge()

        expect(purgeLog()).toBe('The Great Purge is complete. Player 3 and Player 4 received the most votes (1). Player 4 has been sent to the Gulag!')
        expect(useGameStore.getState().players[3].inGulag).toBe(true)
      })

      it('ignores a missing tied target when naming who was sent', () => {
        const { voteInGreatPurge, resolveGreatPurge, players } = useGameStore.getState()
        voteInGreatPurge(players[0].id, 'ghost')
        voteInGreatPurge(players[1].id, players[2].id)

        resolveGreatPurge()

        expect(purgeLog()).toBe('The Great Purge is complete. Player 3 received the most votes (1) and has been sent to the Gulag!')
      })

      it('sends a tied target jailed by a voucher consequence only once, and names them as sent', () => {
        const { voteInGreatPurge, resolveGreatPurge, sendToGulag, createVoucher, players } = useGameStore.getState()
        // Player 3 vouches for Player 1, so sending Player 1 also sends Player 3
        sendToGulag(players[0].id, 'enemyOfState')
        createVoucher(players[0].id, players[2].id)
        const gulagEntriesBefore = useGameStore.getState().gameLog
          .filter(log => log.message.includes(`${players[2].name} sent to Gulag:`)).length
        voteInGreatPurge(players[1].id, players[0].id)
        voteInGreatPurge(players[3].id, players[2].id)

        resolveGreatPurge()

        const state = useGameStore.getState()
        expect(state.players[0].inGulag).toBe(true)
        expect(state.players[2].inGulag).toBe(true)
        const gulagEntriesAfter = state.gameLog
          .filter(log => log.message.includes(`${players[2].name} sent to Gulag:`)).length
        expect(gulagEntriesAfter - gulagEntriesBefore).toBe(1)
        expect(purgeLog()).toBe('The Great Purge is complete. Player 1 and Player 3 received the most votes (1) and have been sent to the Gulag!')
      })

      it('says nobody was sent when the Tank uses its Gulag immunity', () => {
        useGameStore.getState().resetGame()
        useGameStore.getState().initializePlayers([
          { name: 'Tank Player', piece: 'tank', isStalin: false },
          { name: 'Player 2', piece: 'redStar', isStalin: false }
        ])
        const { initiateGreatPurge, voteInGreatPurge, resolveGreatPurge, players } = useGameStore.getState()
        initiateGreatPurge()
        voteInGreatPurge(players[1].id, players[0].id)

        resolveGreatPurge()

        const tank = useGameStore.getState().players[0]
        expect(tank.inGulag).toBe(false)
        expect(tank.hasUsedTankGulagImmunity).toBe(true)
        expect(purgeLog()).toBe('The Great Purge is complete. Tank Player received the most votes (1), but nobody was sent to the Gulag.')
      })
    })

    describe('eliminated players and Stalin take no part (#346)', () => {
      const eliminate = (id: string): void => {
        useGameStore.setState(state => ({
          players: state.players.map(p => p.id === id ? { ...p, isEliminated: true } : p)
        }))
      }

      it('ignores a vote cast by an eliminated player', () => {
        const { players } = useGameStore.getState()
        eliminate(players[3].id)

        useGameStore.getState().voteInGreatPurge(players[3].id, players[0].id)

        expect(useGameStore.getState().activeGreatPurge?.votes).toEqual({})
      })

      it('keeps an earlier valid vote when a player then votes for an eliminated player', () => {
        const { players } = useGameStore.getState()
        useGameStore.getState().voteInGreatPurge(players[0].id, players[1].id)
        eliminate(players[3].id)

        useGameStore.getState().voteInGreatPurge(players[0].id, players[3].id)

        expect(useGameStore.getState().activeGreatPurge?.votes).toEqual({ [players[0].id]: players[1].id })
      })

      it('ignores a vote for an eliminated player', () => {
        const { players } = useGameStore.getState()
        eliminate(players[3].id)

        useGameStore.getState().voteInGreatPurge(players[0].id, players[3].id)

        expect(useGameStore.getState().activeGreatPurge?.votes).toEqual({})
      })

      it('ignores votes from and for Stalin', () => {
        useGameStore.getState().resetGame()
        useGameStore.getState().initializePlayers([
          { name: 'Stalin', piece: null, isStalin: true },
          { name: 'Ann', piece: 'hammer', isStalin: false }
        ])
        useGameStore.getState().initiateGreatPurge()

        useGameStore.getState().voteInGreatPurge('player-0', 'player-1')
        useGameStore.getState().voteInGreatPurge('player-1', 'player-0')

        expect(useGameStore.getState().activeGreatPurge?.votes).toEqual({})
      })

      it('does not count a self-vote already held in state, such as one from an older save (#365)', () => {
        const { players } = useGameStore.getState()
        // Player 1's vote for themselves (held before the store rejected
        // self-votes) would tie them with Player 2, who has the only valid vote
        useGameStore.setState(state => ({
          activeGreatPurge: state.activeGreatPurge == null
            ? null
            : {
                ...state.activeGreatPurge,
                votes: { [players[0].id]: players[0].id, [players[2].id]: players[1].id }
              }
        }))

        useGameStore.getState().resolveGreatPurge()

        const after = useGameStore.getState().players
        expect(after[0].inGulag).toBe(false)
        expect(after[1].inGulag).toBe(true)
      })

      it('neither counts nor jails players eliminated after the votes were cast', () => {
        const { players, voteInGreatPurge } = useGameStore.getState()
        // Player 4 gets the most votes, then is eliminated; Player 3's vote
        // comes from a player who is then eliminated too
        voteInGreatPurge(players[0].id, players[3].id)
        voteInGreatPurge(players[1].id, players[3].id)
        voteInGreatPurge(players[2].id, players[1].id)
        voteInGreatPurge(players[3].id, players[1].id)
        eliminate(players[3].id)

        useGameStore.getState().resolveGreatPurge()

        const state = useGameStore.getState()
        expect(state.players[3].inGulag).toBe(false)
        expect(state.players[3].rank).toBe(players[3].rank)
        expect(state.players[1].inGulag).toBe(true)
        expect(state.gameLog.some(log =>
          log.message === 'The Great Purge is complete. Player 2 received the most votes (1) and has been sent to the Gulag!'
        )).toBe(true)
      })
    })
  })

  describe('Great Purge - Integration', () => {
    it('should complete full Great Purge flow from initiation to resolution', () => {
      const { initiateGreatPurge, voteInGreatPurge, resolveGreatPurge, players } = useGameStore.getState()

      // Step 1: Initiate
      initiateGreatPurge()
      expect(useGameStore.getState().activeGreatPurge?.isActive).toBe(true)

      // Step 2: All players vote
      voteInGreatPurge(players[0].id, players[1].id)
      voteInGreatPurge(players[1].id, players[2].id)
      voteInGreatPurge(players[2].id, players[1].id)
      voteInGreatPurge(players[3].id, players[0].id)

      // Step 3: Resolve
      resolveGreatPurge()

      const state = useGameStore.getState()
      expect(state.activeGreatPurge).toBeNull()
      expect(state.greatPurgeUsed).toBe(true)

      const targetPlayer = state.players.find(p => p.id === players[1].id)
      expect(targetPlayer?.inGulag).toBe(true)
    })

    it('should maintain Great Purge used flag across multiple resolves', () => {
      const { initiateGreatPurge, resolveGreatPurge } = useGameStore.getState()

      initiateGreatPurge()
      expect(useGameStore.getState().greatPurgeUsed).toBe(true)

      resolveGreatPurge()
      expect(useGameStore.getState().greatPurgeUsed).toBe(true)
    })
  })
})
