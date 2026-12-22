// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PropertyPurchaseModal } from '../../components/modals/PropertyPurchaseModal'
import { useGameStore } from '../../store/gameStore'
import type { Player } from '../../types/game'

// Board spaces used below (from src/data/spaces.ts)
const CAMP_VORKUTA = 1 // siberian, ₽60, no special rule
const COMMUNIST_TEST = 2 // card space, no base cost
const KOLKHOZ_SUNRISE = 6 // collective, ₽100, special rule
const STATE_ELECTRICITY = 12 // utility, ₽150, no base quota
const POLITBURO = 31 // elite, ₽300
const LENIN_MAUSOLEUM = 37 // kremlin, ₽350

function setupBuyer (overrides: Partial<Player> = {}, piece: Player['piece'] = 'hammer'): string {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece, isStalin: false }
  ])
  useGameStore.getState().initializeProperties()
  const ann = useGameStore.getState().players.find((p) => p.name === 'Ann')
  if (!ann) throw new Error('player missing')
  useGameStore.getState().updatePlayer(ann.id, { rubles: 1500, rank: 'proletariat', ...overrides })
  useGameStore.setState({
    gamePhase: 'playing',
    currentPlayerIndex: 1,
    turnPhase: 'resolving',
    pendingAction: { type: 'property-purchase', data: { spaceId: CAMP_VORKUTA, playerId: ann.id } }
  })
  return ann.id
}

function getPlayer (id: string): Player {
  const player = useGameStore.getState().players.find((p) => p.id === id)
  if (!player) throw new Error('player missing')
  return player
}

function custodianOf (spaceId: number): string | null | undefined {
  return useGameStore.getState().properties.find((p) => p.spaceId === spaceId)?.custodianId
}

function decreePrice (price?: number): void {
  if (price !== undefined) {
    fireEvent.change(screen.getByLabelText('Set Price (₽):'), { target: { value: String(price) } })
  }
  fireEvent.click(screen.getByText('DECREE THE PRICE'))
}

describe('PropertyPurchaseModal - renders nothing for invalid input', () => {
  it('when the space does not exist', () => {
    const id = setupBuyer()
    const { container } = render(<PropertyPurchaseModal spaceId={999} playerId={id} onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('when the player does not exist', () => {
    setupBuyer()
    const { container } = render(<PropertyPurchaseModal spaceId={CAMP_VORKUTA} playerId="nobody" onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('when the property has not been set up', () => {
    const id = setupBuyer()
    useGameStore.setState({ properties: [] })
    const { container } = render(<PropertyPurchaseModal spaceId={CAMP_VORKUTA} playerId={id} onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('when the space has no base cost', () => {
    const id = setupBuyer()
    useGameStore.setState({
      properties: [{ spaceId: COMMUNIST_TEST, custodianId: null, collectivizationLevel: 0, mortgaged: false }]
    })
    const { container } = render(<PropertyPurchaseModal spaceId={COMMUNIST_TEST} playerId={id} onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('PropertyPurchaseModal - an unrestricted property', () => {
  let annId: string

  beforeEach(() => {
    annId = setupBuyer()
  })

  it('shows the property details and the collectivisation ladder, without restrictions', () => {
    render(<PropertyPurchaseModal spaceId={CAMP_VORKUTA} playerId={annId} onClose={vi.fn()} />)

    expect(screen.getByText('Camp Vorkuta')).toBeInTheDocument()
    expect(screen.getByText('Base Quota: ₽2')).toBeInTheDocument()
    expect(screen.getByText('Collectivization Levels:')).toBeInTheDocument()
    expect(screen.getByText('★')).toBeInTheDocument() // only the top level has five stars
    expect(screen.queryByText('⚠ Special Rule:')).not.toBeInTheDocument()
    expect(screen.queryByText('⚠ RANK RESTRICTION:')).not.toBeInTheDocument()
    expect(screen.queryByText(/Stalin's Price/)).not.toBeInTheDocument()
  })

  it('shows the special rule reminder when the space has one', () => {
    render(<PropertyPurchaseModal spaceId={KOLKHOZ_SUNRISE} playerId={annId} onClose={vi.fn()} />)
    expect(screen.getByText('⚠ Special Rule:')).toBeInTheDocument()
  })

  it("buys the property at Stalin's price and ends the turn", () => {
    const onClose = vi.fn()
    render(<PropertyPurchaseModal spaceId={CAMP_VORKUTA} playerId={annId} onClose={onClose} />)

    decreePrice(90)

    expect(screen.getByText("Stalin's Price:").nextElementSibling).toHaveTextContent('₽90')
    expect(screen.getByText('Your Balance:').nextElementSibling).toHaveTextContent('₽1500')
    expect(screen.queryByText('DECREE THE PRICE')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'ACCEPT - Become Custodian' }))

    expect(custodianOf(CAMP_VORKUTA)).toBe(annId)
    expect(getPlayer(annId).rubles).toBe(1410)
    expect(useGameStore.getState().pendingAction).toBeNull()
    expect(useGameStore.getState().turnPhase).toBe('post-turn')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('lets the player decline, leaving the property with the State', () => {
    const onClose = vi.fn()
    render(<PropertyPurchaseModal spaceId={CAMP_VORKUTA} playerId={annId} onClose={onClose} />)
    decreePrice()

    fireEvent.click(screen.getByRole('button', { name: 'DECLINE - Leave for the State' }))

    expect(custodianOf(CAMP_VORKUTA)).toBeNull()
    expect(getPlayer(annId).rubles).toBe(1500)
    expect(useGameStore.getState().turnPhase).toBe('post-turn')
    expect(onClose).toHaveBeenCalledTimes(1)
    const log = useGameStore.getState().gameLog
    expect(log[log.length - 1]?.message).toBe('Ann declined custodianship of Camp Vorkuta')
  })

  it('blocks accepting when the player cannot afford the price', () => {
    useGameStore.getState().updatePlayer(annId, { rubles: 50 })
    render(<PropertyPurchaseModal spaceId={CAMP_VORKUTA} playerId={annId} onClose={vi.fn()} />)
    decreePrice(60)

    expect(screen.getByRole('button', { name: 'ACCEPT - Become Custodian' })).toBeDisabled()
    expect(screen.getByText('Insufficient rubles to accept this offer')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'DECLINE - Leave for the State' })).toBeEnabled()
  })
})

describe('PropertyPurchaseModal - rank and piece restrictions', () => {
  it.each<[string, number, string]>([
    ['elite', POLITBURO, 'Green properties require Party Member rank or higher'],
    ['kremlin', LENIN_MAUSOLEUM, 'Kremlin Complex properties require Inner Circle rank']
  ])('explains the %s restriction and offers only to decline', (_group, spaceId, message) => {
    const id = setupBuyer()
    render(<PropertyPurchaseModal spaceId={spaceId} playerId={id} onClose={vi.fn()} />)

    expect(screen.getByText('⚠ RANK RESTRICTION:').parentElement).toHaveTextContent(message)
    decreePrice()

    expect(screen.getByRole('button', { name: 'INSUFFICIENT RANK' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'DECLINE - Leave for the State' })).toBeEnabled()
  })

  it('lets a Party Member take an elite property', () => {
    const id = setupBuyer({ rank: 'partyMember' })
    render(<PropertyPurchaseModal spaceId={POLITBURO} playerId={id} onClose={vi.fn()} />)

    expect(screen.queryByText('⚠ RANK RESTRICTION:')).not.toBeInTheDocument()
    decreePrice()
    fireEvent.click(screen.getByRole('button', { name: 'ACCEPT - Become Custodian' }))

    expect(custodianOf(POLITBURO)).toBe(id)
  })

  it('stops a Tank from taking a collective farm, without a rank message', () => {
    const id = setupBuyer({}, 'tank')
    render(<PropertyPurchaseModal spaceId={KOLKHOZ_SUNRISE} playerId={id} onClose={vi.fn()} />)

    expect(screen.queryByText('⚠ RANK RESTRICTION:')).not.toBeInTheDocument()
    decreePrice()

    expect(screen.getByRole('button', { name: 'INSUFFICIENT RANK' })).toBeDisabled()
  })
})

describe('PropertyPurchaseModal - utilities', () => {
  it('shows the utility restriction and no base quota', () => {
    const id = setupBuyer()
    render(<PropertyPurchaseModal spaceId={STATE_ELECTRICITY} playerId={id} onClose={vi.fn()} />)

    expect(screen.getByText('Base Quota: ₽N/A')).toBeInTheDocument()
    expect(screen.getByText('⚠ RANK RESTRICTION:').parentElement).toHaveTextContent(
      'Means of Production require Commissar rank or higher.'
    )
  })

  it('makes a low-ranked player who can afford it donate the price to the State', () => {
    const id = setupBuyer()
    const treasuryBefore = useGameStore.getState().stateTreasury
    const onClose = vi.fn()
    render(<PropertyPurchaseModal spaceId={STATE_ELECTRICITY} playerId={id} onClose={onClose} />)
    decreePrice(200)

    fireEvent.click(screen.getByRole('button', { name: 'DONATE to State' }))

    expect(getPlayer(id).rubles).toBe(1300)
    expect(useGameStore.getState().stateTreasury).toBe(treasuryBefore + 200)
    expect(custodianOf(STATE_ELECTRICITY)).toBeNull()
    expect(useGameStore.getState().turnPhase).toBe('post-turn')
    expect(onClose).toHaveBeenCalledTimes(1)
    const log = useGameStore.getState().gameLog
    expect(log[log.length - 1]?.message).toBe(
      'Ann donated ₽200 to the State Treasury (utilities require Commissar+ rank)'
    )
  })

  it('lets a Commissar become custodian of a utility', () => {
    const id = setupBuyer({ rank: 'commissar' })
    render(<PropertyPurchaseModal spaceId={STATE_ELECTRICITY} playerId={id} onClose={vi.fn()} />)

    expect(screen.queryByText('⚠ RANK RESTRICTION:')).not.toBeInTheDocument()
    decreePrice()
    fireEvent.click(screen.getByRole('button', { name: 'ACCEPT - Become Custodian' }))

    expect(custodianOf(STATE_ELECTRICITY)).toBe(id)
    expect(getPlayer(id).rubles).toBe(1350)
  })
})
