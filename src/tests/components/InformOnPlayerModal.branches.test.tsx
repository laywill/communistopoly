// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { InformOnPlayerModal } from '../../components/modals/InformOnPlayerModal'
import { useGameStore } from '../../store/gameStore'
import type { Player } from '../../types/game'

interface Ids {
  ann: string
  ben: string
  lena: string
  cat: string
  dan: string
}

/** Ann (in the Gulag) informs; Ben is fair game, Lena is protected, Cat is jailed, Dan is out. */
function setupGame (): Ids {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
    { name: 'Lena', piece: 'statueOfLenin', isStalin: false },
    { name: 'Cat', piece: 'tank', isStalin: false },
    { name: 'Dan', piece: 'vodkaBottle', isStalin: false }
  ])
  const byName = (name: string): string => {
    const player = useGameStore.getState().players.find((p) => p.name === name)
    if (!player) throw new Error(`player ${name} missing`)
    return player.id
  }
  const ids: Ids = { ann: byName('Ann'), ben: byName('Ben'), lena: byName('Lena'), cat: byName('Cat'), dan: byName('Dan') }
  const { updatePlayer } = useGameStore.getState()
  updatePlayer(ids.ann, { inGulag: true, gulagTurns: 2 })
  updatePlayer(ids.ben, { rank: 'innerCircle', rubles: 1234, properties: ['1', '3'] })
  updatePlayer(ids.lena, { rank: 'commissar' })
  updatePlayer(ids.cat, { inGulag: true })
  updatePlayer(ids.dan, { isEliminated: true })
  useGameStore.setState({
    gamePhase: 'playing',
    currentPlayerIndex: 1,
    turnPhase: 'pre-roll',
    pendingAction: { type: 'inform-on-player', data: { informerId: ids.ann } }
  })
  return ids
}

function getPlayer (id: string): Player {
  const player = useGameStore.getState().players.find((p) => p.id === id)
  if (!player) throw new Error('player missing')
  return player
}

describe('InformOnPlayerModal - further branches', () => {
  let ids: Ids

  beforeEach(() => {
    vi.useFakeTimers()
    ids = setupGame()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders nothing when the informer does not exist', () => {
    const { container } = render(<InformOnPlayerModal informerId="nobody" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('lists only accusable comrades with their rank, rubles and holdings', () => {
    render(<InformOnPlayerModal informerId={ids.ann} />)

    expect(screen.getByText(/Day 3 in the Gulag/)).toBeInTheDocument()
    expect(screen.getByText('Rank: Inner Circle • ₽1234 • Props: 2')).toBeInTheDocument()
    expect(screen.queryByText('Cat')).not.toBeInTheDocument()
    expect(screen.queryByText('Dan')).not.toBeInTheDocument()
    expect(screen.queryByText('Stalin')).not.toBeInTheDocument()
  })

  it('shows Statue of Lenin holders of higher rank as protected rather than accusable', () => {
    render(<InformOnPlayerModal informerId={ids.ann} />)

    expect(screen.getByText('🗿 PROTECTED COMRADES')).toBeInTheDocument()
    const lena = screen.getByText('Lena')
    expect(lena.parentElement).toHaveTextContent(
      "Lena - Lena's Statue of Lenin protects from denouncement by lower ranks"
    )
  })

  it('omits the protected section when nobody is protected', () => {
    useGameStore.getState().updatePlayer(ids.lena, { rank: 'proletariat' })
    render(<InformOnPlayerModal informerId={ids.ann} />)

    expect(screen.queryByText('🗿 PROTECTED COMRADES')).not.toBeInTheDocument()
    expect(screen.getByText('Rank: Proletariat • ₽1500 • Props: 0')).toBeInTheDocument()
  })

  it('shows Party Member and Commissar ranks by their display names', () => {
    useGameStore.getState().updatePlayer(ids.ben, { rank: 'partyMember' })
    useGameStore.getState().updatePlayer(ids.ann, { rank: 'innerCircle' })
    render(<InformOnPlayerModal informerId={ids.ann} />)

    expect(screen.getByText(/Rank: Party Member/)).toBeInTheDocument()
    expect(screen.getByText(/Rank: Commissar/)).toBeInTheDocument()
  })

  it('offers only a way back when there is nobody to accuse', () => {
    useGameStore.getState().updatePlayer(ids.ben, { inGulag: true })
    render(<InformOnPlayerModal informerId={ids.ann} />)

    expect(screen.getByText('No eligible comrades to accuse.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Return to Gulag Options' }))
    expect(useGameStore.getState().pendingAction).toEqual({ type: 'gulag-escape-choice', data: { playerId: ids.ann } })
  })

  it('needs both a target and a non-blank accusation before it can be submitted', () => {
    render(<InformOnPlayerModal informerId={ids.ann} />)
    const submit = screen.getByRole('button', { name: 'Submit Accusation' })

    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '   ' } })
    fireEvent.click(screen.getByText('Ben'))
    expect(submit).toBeDisabled()
    expect(screen.queryByText('Preview:')).not.toBeInTheDocument()
    expect(screen.getByText('3/200 characters')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hoarding grain' } })
    expect(submit).toBeEnabled()
    expect(screen.getByText('Preview:')).toBeInTheDocument()
    expect(screen.getByText('"Hoarding grain"')).toBeInTheDocument()
    expect(screen.getByText('Accused: Ben')).toBeInTheDocument()
    expect(screen.getByText('Ben').closest('div[style]')?.parentElement).toHaveTextContent('✓')
  })

  it('asks Stalin for a verdict and shows the pending state', () => {
    render(<InformOnPlayerModal informerId={ids.ann} />)
    fireEvent.click(screen.getByText('Ben'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hoarding grain' } })

    fireEvent.click(screen.getByRole('button', { name: 'Submit Accusation' }))

    expect(screen.getByText("STALIN'S JUDGEMENT")).toBeInTheDocument()
    expect(screen.getByText(/Does Stalin find Ben GUILTY\?/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: "Awaiting Stalin's Judgement..." })).toBeDisabled()
  })

  it('swaps places when Stalin finds the accused guilty, then closes', () => {
    render(<InformOnPlayerModal informerId={ids.ann} />)
    fireEvent.click(screen.getByText('Ben'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hoarding grain' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit Accusation' }))

    fireEvent.click(screen.getByRole('button', { name: 'Guilty' }))

    expect(screen.getByText('GUILTY!')).toBeInTheDocument()
    expect(screen.getByText('Stalin has found Ben GUILTY')).toBeInTheDocument()
    expect(screen.getByText('Ben takes your place in the Gulag.')).toBeInTheDocument()
    expect(getPlayer(ids.ann).inGulag).toBe(false)
    expect(getPlayer(ids.ann).gulagTurns).toBe(0)
    expect(getPlayer(ids.ben).inGulag).toBe(true)

    act(() => { vi.advanceTimersByTime(3000) })
    expect(useGameStore.getState().pendingAction).toBeNull()
  })

  it("extends the informer's sentence when Stalin finds the accused innocent", () => {
    render(<InformOnPlayerModal informerId={ids.ann} />)
    fireEvent.click(screen.getByText('Ben'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hoarding grain' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit Accusation' }))

    fireEvent.click(screen.getByRole('button', { name: 'Innocent' }))

    expect(screen.getByText('INNOCENT!')).toBeInTheDocument()
    expect(screen.getByText('Stalin has found Ben INNOCENT')).toBeInTheDocument()
    expect(getPlayer(ids.ann).gulagTurns).toBe(4)
    expect(getPlayer(ids.ben).inGulag).toBe(false)
  })
})
