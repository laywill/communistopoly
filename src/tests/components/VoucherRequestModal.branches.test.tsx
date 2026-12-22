// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { VoucherRequestModal } from '../../components/modals/VoucherRequestModal'
import { useGameStore } from '../../store/gameStore'
import type { Player } from '../../types/game'

interface Ids {
  ann: string
  ben: string
  cat: string
  dan: string
  eve: string
}

/** Ann is the prisoner; Ben and Cat may vouch, Dan is jailed and Eve is out. */
function setupGame (): Ids {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
    { name: 'Cat', piece: 'tank', isStalin: false },
    { name: 'Dan', piece: 'vodkaBottle', isStalin: false },
    { name: 'Eve', piece: 'breadLoaf', isStalin: false }
  ])
  const byName = (name: string): string => {
    const player = useGameStore.getState().players.find((p) => p.name === name)
    if (!player) throw new Error(`player ${name} missing`)
    return player.id
  }
  const ids: Ids = { ann: byName('Ann'), ben: byName('Ben'), cat: byName('Cat'), dan: byName('Dan'), eve: byName('Eve') }
  const { updatePlayer } = useGameStore.getState()
  updatePlayer(ids.ann, { inGulag: true, gulagTurns: 1 })
  updatePlayer(ids.ben, { rank: 'commissar', rubles: 900 })
  updatePlayer(ids.cat, { rank: 'innerCircle', rubles: 700 })
  updatePlayer(ids.dan, { inGulag: true })
  updatePlayer(ids.eve, { isEliminated: true })
  useGameStore.setState({
    gamePhase: 'playing',
    currentPlayerIndex: 1,
    turnPhase: 'pre-roll',
    pendingAction: { type: 'voucher-request', data: { prisonerId: ids.ann } }
  })
  return ids
}

function getPlayer (id: string): Player {
  const player = useGameStore.getState().players.find((p) => p.id === id)
  if (!player) throw new Error('player missing')
  return player
}

describe('VoucherRequestModal - further branches', () => {
  let ids: Ids

  beforeEach(() => {
    ids = setupGame()
  })

  it('renders nothing when the prisoner does not exist', () => {
    const { container } = render(<VoucherRequestModal prisonerId="nobody" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('lists only free, living comrades with their rank and rubles', () => {
    render(<VoucherRequestModal prisonerId={ids.ann} />)

    expect(screen.getByText('Rank: Commissar • ₽900')).toBeInTheDocument()
    expect(screen.getByText('Rank: Inner Circle • ₽700')).toBeInTheDocument()
    expect(screen.queryByText('Dan')).not.toBeInTheDocument()
    expect(screen.queryByText('Eve')).not.toBeInTheDocument()
    expect(screen.queryByText('Stalin')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Request Voucher' })).toBeDisabled()
  })

  it('shows Proletariat and Party Member ranks by their display names', () => {
    useGameStore.getState().updatePlayer(ids.ben, { rank: 'proletariat' })
    useGameStore.getState().updatePlayer(ids.cat, { rank: 'partyMember' })
    render(<VoucherRequestModal prisonerId={ids.ann} />)

    expect(screen.getByText('Rank: Proletariat • ₽900')).toBeInTheDocument()
    expect(screen.getByText('Rank: Party Member • ₽700')).toBeInTheDocument()
  })

  it('offers only a way back when nobody can vouch', () => {
    useGameStore.getState().updatePlayer(ids.ben, { inGulag: true })
    useGameStore.getState().updatePlayer(ids.cat, { isEliminated: true })
    render(<VoucherRequestModal prisonerId={ids.ann} />)

    expect(screen.getByText('No eligible comrades available to vouch for you.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Return to Gulag Options' }))

    expect(useGameStore.getState().pendingAction).toEqual({ type: 'gulag-escape-choice', data: { playerId: ids.ann } })
  })

  it('marks the chosen comrade and asks them to accept', () => {
    render(<VoucherRequestModal prisonerId={ids.ann} />)

    fireEvent.click(screen.getByText('Cat'))
    expect(screen.getByText('Cat').closest('div[style]')?.parentElement).toHaveTextContent('✓')
    expect(screen.getByText('Ben').closest('div[style]')?.parentElement).not.toHaveTextContent('✓')

    fireEvent.click(screen.getByRole('button', { name: 'Request Voucher' }))

    expect(screen.getByText('VOUCHER REQUEST')).toBeInTheDocument()
    expect(screen.getByText(/Cat, do you accept to vouch for Ann's release/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Waiting for response...' })).toBeDisabled()
  })

  it('releases the prisoner when the comrade accepts', () => {
    render(<VoucherRequestModal prisonerId={ids.ann} />)
    fireEvent.click(screen.getByText('Ben'))
    fireEvent.click(screen.getByRole('button', { name: 'Request Voucher' }))

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }))

    expect(screen.getByText('VOUCHER ACCEPTED')).toBeInTheDocument()
    expect(screen.getByText('Ann has been released!')).toBeInTheDocument()
    expect(getPlayer(ids.ann).inGulag).toBe(false)
    expect(useGameStore.getState().activeVouchers).toHaveLength(1)
    expect(useGameStore.getState().activeVouchers[0]).toMatchObject({ prisonerId: ids.ann, voucherId: ids.ben })
  })

  it('tells the prisoner they remain jailed when the comrade declines', () => {
    render(<VoucherRequestModal prisonerId={ids.ann} />)
    fireEvent.click(screen.getByText('Ben'))
    fireEvent.click(screen.getByRole('button', { name: 'Request Voucher' }))

    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))

    expect(screen.getByText('VOUCHER DECLINED')).toBeInTheDocument()
    expect(screen.getByText('You remain in the Gulag.')).toBeInTheDocument()
    expect(getPlayer(ids.ann).inGulag).toBe(true)
    const log = useGameStore.getState().gameLog
    expect(log[log.length - 1]?.message).toBe("Ben declined to vouch for Ann's release")
  })
})
