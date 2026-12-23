// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { BreadlineModal } from '../../components/modals/BreadlineModal'
import { useGameStore } from '../../store/gameStore'
import { createTestProperty } from '../helpers/gameStateHelpers'

const CAMP_VORKUTA = 1
const CAMP_KOLYMA = 3
const KOLKHOZ_SUNRISE = 6
const UNKNOWN_SPACE = 999

interface Ids {
  ann: string
  ben: string
  cat: string
}

function setupGame (): Ids {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
    { name: 'Cat', piece: 'tank', isStalin: false }
  ])
  const byName = (name: string): string => {
    const player = useGameStore.getState().players.find((p) => p.name === name)
    if (!player) throw new Error(`player ${name} missing`)
    return player.id
  }
  const ids: Ids = { ann: byName('Ann'), ben: byName('Ben'), cat: byName('Cat') }
  useGameStore.setState({ turnPhase: 'resolving', pendingAction: { type: 'breadline-contribution', data: { playerId: ids.ann } } })
  return ids
}

/** Gives Ben and Cat properties so the property option appears for each. */
function giveProperties (ids: Ids): void {
  useGameStore.setState({
    properties: [
      createTestProperty(CAMP_VORKUTA, { custodianId: ids.ben }),
      createTestProperty(UNKNOWN_SPACE, { custodianId: ids.ben }),
      createTestProperty(KOLKHOZ_SUNRISE, { custodianId: ids.ben, mortgaged: true }),
      createTestProperty(CAMP_KOLYMA, { custodianId: ids.cat })
    ]
  })
  const { updatePlayer } = useGameStore.getState()
  updatePlayer(ids.ben, { properties: [String(CAMP_VORKUTA), String(UNKNOWN_SPACE), String(KOLKHOZ_SUNRISE)] })
  updatePlayer(ids.cat, { properties: [String(CAMP_KOLYMA)] })
}

function custodianOf (spaceId: number): string | null | undefined {
  return useGameStore.getState().properties.find((p) => p.spaceId === spaceId)?.custodianId
}

function lastLogMessage (): string | undefined {
  const log = useGameStore.getState().gameLog
  return log[log.length - 1]?.message
}

describe('BreadlineModal - further branches', () => {
  let ids: Ids

  beforeEach(() => {
    ids = setupGame()
  })

  it('renders nothing when the landing player does not exist', () => {
    const { container } = render(<BreadlineModal landingPlayerId="nobody" onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the contributor, their balance, progress and no property option when they own none', () => {
    render(<BreadlineModal landingPlayerId={ids.ann} onClose={vi.fn()} />)

    expect(screen.getByText('Breadline Contribution')).toBeInTheDocument()
    expect(screen.getByText('Ben')).toBeInTheDocument()
    expect(screen.getByText('Your Properties:').nextElementSibling).toHaveTextContent('0')
    expect(screen.getByText('Contributor 1 of 2')).toBeInTheDocument()
    expect(screen.getByText('You will owe Ann a favour')).toBeInTheDocument()
    expect(screen.queryByText('🏭 Give a Property')).not.toBeInTheDocument()
    expect(screen.queryByText('Insufficient funds')).not.toBeInTheDocument()
  })

  it('offers only unmortgaged properties, naming unknown spaces by number', () => {
    giveProperties(ids)
    render(<BreadlineModal landingPlayerId={ids.ann} onClose={vi.fn()} />)

    expect(screen.getByText('Your Properties:').nextElementSibling).toHaveTextContent('2')
    const options = screen.getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['Select property...', 'Camp Vorkuta', 'Property 999'])
    expect(screen.getByRole('button', { name: 'GIVE SELECTED PROPERTY' })).toBeDisabled()
  })

  it('transfers the selected property to the landing player and reports it in the plural', () => {
    giveProperties(ids)
    const onClose = vi.fn()
    render(<BreadlineModal landingPlayerId={ids.ann} onClose={onClose} />)

    // Ben gives Camp Vorkuta
    fireEvent.change(screen.getByRole('combobox'), { target: { value: String(CAMP_VORKUTA) } })
    expect(screen.getByRole('button', { name: 'GIVE SELECTED PROPERTY' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'GIVE SELECTED PROPERTY' }))

    expect(custodianOf(CAMP_VORKUTA)).toBe(ids.ann)
    expect(lastLogMessage()).toBe('Ben contributed Camp Vorkuta to Ann at the Breadline')

    // Cat's turn: the selection has been cleared
    expect(screen.getByText('Contributor 2 of 2')).toBeInTheDocument()
    expect(screen.getByRole('combobox')).toHaveValue('')
    fireEvent.change(screen.getByRole('combobox'), { target: { value: String(CAMP_KOLYMA) } })
    fireEvent.click(screen.getByRole('button', { name: 'GIVE SELECTED PROPERTY' }))

    expect(custodianOf(CAMP_KOLYMA)).toBe(ids.ann)
    expect(screen.getByText('Breadline Results')).toBeInTheDocument()
    expect(screen.getByText('2 Properties')).toBeInTheDocument()
    expect(screen.queryByText(/in Rubles/)).not.toBeInTheDocument()
    expect(screen.queryByText(/refused to contribute/)).not.toBeInTheDocument()
    expect(screen.queryByText(/No one contributed/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(useGameStore.getState().pendingAction).toBeNull()
    expect(useGameStore.getState().turnPhase).toBe('post-turn')
  })

  it('logs "a property" when the given space is not on the board', () => {
    giveProperties(ids)
    render(<BreadlineModal landingPlayerId={ids.ann} onClose={vi.fn()} />)

    fireEvent.change(screen.getByRole('combobox'), { target: { value: String(UNKNOWN_SPACE) } })
    fireEvent.click(screen.getByRole('button', { name: 'GIVE SELECTED PROPERTY' }))

    expect(lastLogMessage()).toBe('Ben contributed a property to Ann at the Breadline')
  })

  it('reports a single property in the singular', () => {
    giveProperties(ids)
    render(<BreadlineModal landingPlayerId={ids.ann} onClose={vi.fn()} />)

    fireEvent.change(screen.getByRole('combobox'), { target: { value: String(CAMP_VORKUTA) } })
    fireEvent.click(screen.getByRole('button', { name: 'GIVE SELECTED PROPERTY' }))
    fireEvent.click(screen.getByText('🤝 Owe a Favour'))

    expect(screen.getByText('1 Property')).toBeInTheDocument()
    expect(screen.getByText('1 Favour owed')).toBeInTheDocument()
  })

  it('totals rubles and pluralises favours and refusals', () => {
    // Add a fourth comrade so two can owe favours and the others refuse
    useGameStore.getState().initializePlayers([
      { name: 'Stalin', piece: null, isStalin: true },
      { name: 'Ann', piece: 'hammer', isStalin: false },
      { name: 'Ben', piece: 'sickle', isStalin: false },
      { name: 'Cat', piece: 'tank', isStalin: false },
      { name: 'Dan', piece: 'vodkaBottle', isStalin: false },
      { name: 'Eve', piece: 'breadLoaf', isStalin: false },
      { name: 'Fay', piece: 'redStar', isStalin: false }
    ])
    const annId = useGameStore.getState().players.find((p) => p.name === 'Ann')?.id ?? ''
    render(<BreadlineModal landingPlayerId={annId} onClose={vi.fn()} />)

    fireEvent.click(screen.getByText('💰 Give ₽50')) // Ben
    fireEvent.click(screen.getByText('💰 Give ₽50')) // Cat
    fireEvent.click(screen.getByText('🤝 Owe a Favour')) // Dan
    fireEvent.click(screen.getByText('🤝 Owe a Favour')) // Eve
    fireEvent.click(screen.getByText('❌ REFUSE')) // Fay

    expect(screen.getByText('₽100 in Rubles')).toBeInTheDocument()
    expect(screen.getByText('2 Favours owed')).toBeInTheDocument()
    expect(screen.getByText('1 player refused to contribute!')).toBeInTheDocument()
    expect(screen.getByText(/can now be denounced/)).toHaveTextContent('Fay can now be denounced by any player.')
  })

  it('lists every refuser by name when more than one refuses', () => {
    render(<BreadlineModal landingPlayerId={ids.ann} onClose={vi.fn()} />)

    fireEvent.click(screen.getByText('❌ REFUSE'))
    fireEvent.click(screen.getByText('❌ REFUSE'))

    expect(screen.getByText('2 players refused to contribute!')).toBeInTheDocument()
    expect(screen.getByText(/can now be denounced/)).toHaveTextContent('Ben, Cat can now be denounced by any player.')
    expect(lastLogMessage()).toBe('Cat REFUSED to contribute at the Breadline - subject to denouncement!')
  })

  it('skips eliminated comrades when choosing contributors', () => {
    useGameStore.getState().updatePlayer(ids.cat, { isEliminated: true })
    render(<BreadlineModal landingPlayerId={ids.ann} onClose={vi.fn()} />)

    expect(screen.getByText('Contributor 1 of 1')).toBeInTheDocument()
    fireEvent.click(screen.getByText('🤝 Owe a Favour'))
    expect(screen.getByText('Breadline Results')).toBeInTheDocument()
  })
})

describe('BreadlineModal - cannot be dismissed from the backdrop', () => {
  it('ignores clicks on the backdrop and card during contribution and on the results', () => {
    const ids = setupGame()
    const onClose = vi.fn()
    const { container } = render(<BreadlineModal landingPlayerId={ids.ann} onClose={onClose} />)
    const clickBackdropAndCard = (): void => {
      const overlay = container.firstChild as HTMLElement
      fireEvent.click(overlay)
      fireEvent.click(overlay.firstChild as HTMLElement)
    }

    clickBackdropAndCard()
    expect(screen.getByText('Breadline Contribution')).toBeInTheDocument()

    fireEvent.click(screen.getByText('🤝 Owe a Favour'))
    fireEvent.click(screen.getByText('🤝 Owe a Favour'))
    clickBackdropAndCard()
    expect(screen.getByText('Breadline Results')).toBeInTheDocument()

    expect(onClose).not.toHaveBeenCalled()
    expect(useGameStore.getState().turnPhase).toBe('resolving')
  })
})
