// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { CommunistTestModal } from '../../components/modals/CommunistTestModal'
import { useGameStore } from '../../store/gameStore'
import type { TestQuestion } from '../../data/communistTestQuestions'
import type { Player } from '../../types/game'

const EASY: TestQuestion = {
  id: 'test-easy',
  difficulty: 'easy',
  question: 'Who leads the Party?',
  answer: 'Stalin',
  acceptableAnswers: ['comrade stalin', 'the leader'],
  reward: 100,
  penalty: 0
}

const HARD: TestQuestion = {
  id: 'test-hard',
  difficulty: 'hard',
  question: 'In which year was the first Five-Year Plan launched?',
  answer: '1928',
  acceptableAnswers: ['1928'],
  reward: 200,
  penalty: 100,
  grantsRankUp: true
}

const TRICK: TestQuestion = {
  id: 'test-trick',
  difficulty: 'trick',
  question: 'Is the Party ever wrong?',
  answer: 'No',
  reward: 0,
  penalty: 0
}

/** Stalin, then the tested comrade Ann as the current player. */
function setupGame (piece: Player['piece'] = 'hammer'): string {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece, isStalin: false }
  ])
  const ann = useGameStore.getState().players.find((p) => p.name === 'Ann')
  if (!ann) throw new Error('player missing')
  useGameStore.getState().updatePlayer(ann.id, { rubles: 1000 })
  useGameStore.setState({
    gamePhase: 'playing',
    currentPlayerIndex: 1,
    turnPhase: 'resolving',
    pendingAction: { type: 'draw-communist-test', data: { playerId: ann.id } }
  })
  return ann.id
}

function getPlayer (id: string): Player {
  const player = useGameStore.getState().players.find((p) => p.id === id)
  if (!player) throw new Error('player missing')
  return player
}

describe('CommunistTestModal - question and result branches', () => {
  let annId: string

  beforeEach(() => {
    annId = setupGame()
  })

  it('renders nothing when the tested player does not exist', () => {
    const { container } = render(<CommunistTestModal question={EASY} testedPlayerId="nobody" onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the question, difficulty, answer, alternatives and both players to the reader', () => {
    render(<CommunistTestModal question={EASY} testedPlayerId={annId} onClose={vi.fn()} />)

    expect(screen.getByText('EASY')).toBeInTheDocument()
    expect(screen.getByText('Who leads the Party?')).toBeInTheDocument()
    expect(screen.getByText('Also accept: comrade stalin, the leader')).toBeInTheDocument()
    expect(screen.getByText('Reader:').nextElementSibling).toHaveTextContent('Stalin')
    expect(screen.getByText('Testing:').nextElementSibling).toHaveTextContent('Ann')
  })

  it('hides the alternatives line when the list is empty', () => {
    render(
      <CommunistTestModal question={{ ...EASY, acceptableAnswers: [] }} testedPlayerId={annId} onClose={vi.fn()} />
    )
    expect(screen.queryByText(/Also accept:/)).not.toBeInTheDocument()
  })

  it('falls back to "Stalin" in the instructions when no Stalin player is recorded', () => {
    useGameStore.setState({ stalinPlayerId: null })
    render(<CommunistTestModal question={HARD} testedPlayerId={annId} onClose={vi.fn()} />)

    expect(screen.getByText('Reader:').nextElementSibling).toBeEmptyDOMElement()
    expect(screen.getByText(/mark their answer below/)).toHaveTextContent('Stalin, mark their answer below:')
  })

  it('pays the reward, announces the promotion and continues for a correct hard answer', () => {
    const onClose = vi.fn()
    render(<CommunistTestModal question={HARD} testedPlayerId={annId} onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: '✓ CORRECT' }))

    expect(screen.getByText('TEST RESULT')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '✓ CORRECT' })).toBeInTheDocument()
    expect(screen.getByText(/receives/)).toHaveTextContent('Ann receives ₽200')
    expect(screen.getByText('🎖 Promoted to next rank!')).toBeInTheDocument()
    expect(screen.queryByText(/Red Star/)).not.toBeInTheDocument()

    const ann = getPlayer(annId)
    expect(ann.rubles).toBe(1200)
    expect(ann.rank).toBe('partyMember')
    expect(useGameStore.getState().turnPhase).toBe('post-turn')
    expect(useGameStore.getState().pendingAction).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('does not announce a promotion for a correct easy answer', () => {
    render(<CommunistTestModal question={EASY} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✓ CORRECT' }))

    expect(screen.getByText(/receives/)).toHaveTextContent('Ann receives ₽100')
    expect(screen.queryByText('🎖 Promoted to next rank!')).not.toBeInTheDocument()
    expect(getPlayer(annId).rubles).toBe(1100)
  })

  it('shows the penalty for a wrong answer to a question that carries one', () => {
    render(<CommunistTestModal question={HARD} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    expect(screen.getByRole('heading', { name: '✗ INCORRECT' })).toBeInTheDocument()
    expect(screen.getByText(/pays penalty/)).toHaveTextContent('Ann pays penalty ₽100')
    expect(screen.queryByText(/receives/)).not.toBeInTheDocument()
    expect(getPlayer(annId).rubles).toBe(900)
    expect(getPlayer(annId).consecutiveFailedTests).toBe(1)
  })

  it('shows no demotion notice on a first failure', () => {
    useGameStore.getState().updatePlayer(annId, { rank: 'partyMember' })
    render(<CommunistTestModal question={HARD} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    expect(screen.getByText(/pays penalty/)).toHaveTextContent('Ann pays penalty ₽100')
    expect(screen.queryByText(/Demoted one rank/)).not.toBeInTheDocument()
    expect(getPlayer(annId).rank).toBe('partyMember')
  })

  it('shows the demotion notice on the second failure in a row, when the store demotes', () => {
    useGameStore.getState().updatePlayer(annId, { consecutiveFailedTests: 1, rank: 'partyMember' })
    render(<CommunistTestModal question={HARD} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    expect(screen.getByText(/pays penalty/)).toHaveTextContent('Ann pays penalty ₽100')
    expect(screen.getByText('⚠ Demoted one rank (2 consecutive failures)')).toBeInTheDocument()
    expect(getPlayer(annId).rank).toBe('proletariat')
    expect(getPlayer(annId).rubles).toBe(900)
  })

  it('shows the demotion notice even when the question carries no penalty', () => {
    useGameStore.getState().updatePlayer(annId, { consecutiveFailedTests: 1, rank: 'commissar' })
    render(<CommunistTestModal question={EASY} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    expect(screen.queryByText(/pays penalty/)).not.toBeInTheDocument()
    expect(screen.getByText('⚠ Demoted one rank (2 consecutive failures)')).toBeInTheDocument()
    expect(getPlayer(annId).rank).toBe('partyMember')
  })

  it('shows no demotion notice when a Proletariat has no rank to lose', () => {
    useGameStore.getState().updatePlayer(annId, { consecutiveFailedTests: 1, rank: 'proletariat' })
    render(<CommunistTestModal question={HARD} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    expect(screen.queryByText(/Demoted one rank/)).not.toBeInTheDocument()
    expect(getPlayer(annId).consecutiveFailedTests).toBe(0)
  })

  it('shows no penalty block for a wrong answer to a question without a penalty', () => {
    render(<CommunistTestModal question={EASY} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    expect(screen.getByRole('heading', { name: '✗ INCORRECT' })).toBeInTheDocument()
    expect(screen.queryByText(/pays penalty/)).not.toBeInTheDocument()
    expect(getPlayer(annId).rubles).toBe(1000)
  })

  it('marks a wrong answer with "wrong" when no Stalin player is recorded', () => {
    useGameStore.setState({ stalinPlayerId: null })
    render(<CommunistTestModal question={EASY} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    expect(getPlayer(annId).consecutiveFailedTests).toBe(1)
    expect(useGameStore.getState().turnPhase).toBe('post-turn')
  })
})

describe('CommunistTestModal - Red Star doubling', () => {
  let annId: string

  beforeEach(() => {
    annId = setupGame('redStar')
  })

  it('doubles the reward shown and warns that double penalties apply', () => {
    render(<CommunistTestModal question={EASY} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✓ CORRECT' }))

    expect(screen.getByText(/receives/)).toHaveTextContent('Ann receives ₽200')
    expect(screen.getByText(/Red Star: Double penalties applied/)).toBeInTheDocument()
    expect(getPlayer(annId).rubles).toBe(1200)
  })

  it('doubles the penalty shown for a wrong answer', () => {
    render(<CommunistTestModal question={HARD} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    expect(screen.getByText(/pays penalty/)).toHaveTextContent('Ann pays penalty ₽200')
    expect(getPlayer(annId).rubles).toBe(800)
  })
})

describe('CommunistTestModal - trick question judgement screen', () => {
  let annId: string

  beforeEach(() => {
    annId = setupGame()
  })

  it('names Stalin as the judge and recaps the question', () => {
    render(<CommunistTestModal question={TRICK} testedPlayerId={annId} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '✓ CORRECT' }))

    expect(screen.getByText("STALIN'S JUDGEMENT")).toBeInTheDocument()
    expect(screen.getByText(/you must judge/)).toHaveTextContent("Stalin, you must judge Ann's answer.")
    expect(screen.getByText('Is the Party ever wrong?')).toBeInTheDocument()
  })

  it('falls back to "Stalin" as the judge when no Stalin player is recorded', () => {
    useGameStore.setState({ stalinPlayerId: null })
    render(<CommunistTestModal question={TRICK} testedPlayerId={annId} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    expect(screen.getByText(/you must judge/)).toHaveTextContent("Stalin, you must judge Ann's answer.")
  })

  it('shows the result screen and ends the turn once Stalin rewards the answer', () => {
    // The reward amount itself is not asserted: trick-question scoring is #320.
    render(<CommunistTestModal question={TRICK} testedPlayerId={annId} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '✓ CORRECT' }))

    fireEvent.click(screen.getByRole('button', { name: /REWARD/ }))

    expect(screen.getByText('TEST RESULT')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '✓ CORRECT' })).toBeInTheDocument()
    expect(useGameStore.getState().turnPhase).toBe('post-turn')
  })

  it('shows the demotion notice when Stalin punishes a second failure in a row', () => {
    useGameStore.getState().updatePlayer(annId, { consecutiveFailedTests: 1, rank: 'partyMember' })
    render(<CommunistTestModal question={TRICK} testedPlayerId={annId} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    fireEvent.click(screen.getByRole('button', { name: /PUNISH/ }))

    expect(screen.getByRole('heading', { name: '✗ INCORRECT' })).toBeInTheDocument()
    expect(screen.getByText('⚠ Demoted one rank (2 consecutive failures)')).toBeInTheDocument()
    expect(getPlayer(annId).rank).toBe('proletariat')
  })
})

describe('CommunistTestModal - Red Star execution (#344)', () => {
  const EXECUTION = "☠ Ann's Red Star has fallen to Proletariat: executed and out of the game!"

  it('says the Red Star was executed when a second failure demotes a Party Member', () => {
    const annId = setupGame('redStar')
    useGameStore.getState().updatePlayer(annId, { consecutiveFailedTests: 1, rank: 'partyMember' })
    render(<CommunistTestModal question={HARD} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    expect(screen.getByText('⚠ Demoted one rank (2 consecutive failures)')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(EXECUTION)
    expect(getPlayer(annId).isEliminated).toBe(true)
  })

  it('says the Red Star was executed when Stalin punishes a trick question', () => {
    const annId = setupGame('redStar')
    useGameStore.getState().updatePlayer(annId, { consecutiveFailedTests: 1, rank: 'partyMember' })
    render(<CommunistTestModal question={TRICK} testedPlayerId={annId} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    fireEvent.click(screen.getByRole('button', { name: /PUNISH/ }))

    expect(screen.getByRole('alert')).toHaveTextContent(EXECUTION)
    expect(getPlayer(annId).isEliminated).toBe(true)
  })

  it('does not announce an execution when a Red Star is demoted to a rank above Proletariat', () => {
    const annId = setupGame('redStar')
    useGameStore.getState().updatePlayer(annId, { consecutiveFailedTests: 1, rank: 'commissar' })
    render(<CommunistTestModal question={HARD} testedPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '✗ INCORRECT' }))

    expect(screen.getByText('⚠ Demoted one rank (2 consecutive failures)')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(getPlayer(annId).isEliminated).toBe(false)
  })
})

describe('CommunistTestModal - cannot be dismissed from the backdrop', () => {
  function clickBackdropAndCard (container: HTMLElement): void {
    const overlay = container.firstChild as HTMLElement
    fireEvent.click(overlay)
    fireEvent.click(overlay.firstChild as HTMLElement)
  }

  it('stays open through the question, judgement and result screens', () => {
    const annId = setupGame()
    const onClose = vi.fn()
    const { container } = render(<CommunistTestModal question={TRICK} testedPlayerId={annId} onClose={onClose} />)

    clickBackdropAndCard(container)
    expect(screen.getByText('COMMUNIST TEST')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '✓ CORRECT' }))
    clickBackdropAndCard(container)
    expect(screen.getByText("STALIN'S JUDGEMENT")).toBeInTheDocument()

    // Only the screen flow is asserted here: the ACCEPTABLE outcome itself is tracked in #320
    fireEvent.click(screen.getByRole('button', { name: /ACCEPTABLE/ }))
    clickBackdropAndCard(container)
    expect(screen.getByText('TEST RESULT')).toBeInTheDocument()
    expect(useGameStore.getState().turnPhase).toBe('post-turn')

    expect(onClose).not.toHaveBeenCalled()
  })
})
