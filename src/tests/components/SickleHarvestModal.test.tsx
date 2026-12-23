// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SickleHarvestModal } from '../../components/modals/SickleHarvestModal'
import { useGameStore } from '../../store/gameStore'
import { createTestProperty } from '../helpers/gameStateHelpers'

// Board spaces used below (from src/data/spaces.ts)
const CAMP_VORKUTA = 1 // ₽60
const CAMP_KOLYMA = 3 // ₽60
const KOLKHOZ_SUNRISE = 6 // ₽100
const TRACTOR_FACTORY = 11 // ₽140
const STATE_ELECTRICITY = 12 // ₽150 - not below the threshold
const COMMUNIST_TEST = 2 // no base cost
const KOLKHOZ_VICTORY = 9 // ₽120

interface Ids {
  sickle: string
  ann: string
}

function setupGame (): Ids {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Sasha', piece: 'sickle', isStalin: false },
    { name: 'Ann', piece: 'hammer', isStalin: false }
  ])
  const players = useGameStore.getState().players
  const sickle = players.find((p) => p.name === 'Sasha')?.id
  const ann = players.find((p) => p.name === 'Ann')?.id
  if (sickle === undefined || ann === undefined) throw new Error('players missing')
  return { sickle, ann }
}

function custodianOf (spaceId: number): string | null | undefined {
  return useGameStore.getState().properties.find((p) => p.spaceId === spaceId)?.custodianId
}

describe('SickleHarvestModal', () => {
  let ids: Ids

  beforeEach(() => {
    ids = setupGame()
  })

  it('renders nothing when the Sickle player does not exist', () => {
    const { container } = render(<SickleHarvestModal sicklePlayerId="nobody" onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('explains that nothing can be harvested when no rival owns a cheap property', () => {
    useGameStore.setState({
      properties: [
        createTestProperty(CAMP_VORKUTA), // State-owned
        createTestProperty(CAMP_KOLYMA, { custodianId: ids.sickle }), // own property
        createTestProperty(STATE_ELECTRICITY, { custodianId: ids.ann }), // too valuable
        createTestProperty(COMMUNIST_TEST, { custodianId: ids.ann }), // no base cost
        createTestProperty(999, { custodianId: ids.ann }), // unknown space
        createTestProperty(KOLKHOZ_VICTORY, { custodianId: 'ghost' }) // owner no longer exists
      ]
    })
    render(<SickleHarvestModal sicklePlayerId={ids.sickle} onClose={vi.fn()} />)

    expect(screen.getByText('Sasha')).toBeInTheDocument()
    expect(screen.getByText('❌ No harvestable properties available')).toBeInTheDocument()
    expect(screen.queryByText('Select a property to harvest:')).not.toBeInTheDocument()
  })

  it('lists rival properties under ₽150 with owner, value and collectivisation level', () => {
    useGameStore.setState({
      properties: [
        createTestProperty(KOLKHOZ_SUNRISE, { custodianId: ids.ann, collectivizationLevel: 2 }),
        createTestProperty(TRACTOR_FACTORY, { custodianId: ids.ann }),
        createTestProperty(STATE_ELECTRICITY, { custodianId: ids.ann })
      ]
    })
    render(<SickleHarvestModal sicklePlayerId={ids.sickle} onClose={vi.fn()} />)

    expect(screen.getByText('Select a property to harvest:')).toBeInTheDocument()
    const sunrise = screen.getByText('Kolkhoz Sunrise').closest('button')
    const tractor = screen.getByText('Tractor Factory #47').closest('button')
    expect(sunrise).toHaveTextContent('Owner: Ann')
    expect(sunrise).toHaveTextContent('₽100')
    expect(sunrise).toHaveTextContent('Collectivization Level: 2')
    expect(tractor).toHaveTextContent('₽140')
    expect(tractor).not.toHaveTextContent('Collectivization Level')
    expect(screen.queryByText('State Electricity Board')).not.toBeInTheDocument()
  })

  it('harvests the chosen property for the Sickle player and closes', () => {
    useGameStore.getState().initializeProperties()
    useGameStore.getState().setPropertyCustodian(KOLKHOZ_SUNRISE, ids.ann)
    const onClose = vi.fn()
    render(<SickleHarvestModal sicklePlayerId={ids.sickle} onClose={onClose} />)

    fireEvent.click(screen.getByText('Kolkhoz Sunrise'))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(custodianOf(KOLKHOZ_SUNRISE)).toBe(ids.sickle)
    expect(useGameStore.getState().players.find((p) => p.id === ids.sickle)?.hasUsedSickleHarvest).toBe(true)
  })

  it('closes without harvesting on cancel or backdrop click, but not on a click inside the modal', () => {
    useGameStore.getState().initializeProperties()
    useGameStore.getState().setPropertyCustodian(KOLKHOZ_SUNRISE, ids.ann)
    const onClose = vi.fn()
    const { container } = render(<SickleHarvestModal sicklePlayerId={ids.sickle} onClose={onClose} />)
    const overlay = container.firstChild as HTMLElement

    fireEvent.click(overlay.firstChild as HTMLElement)
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(overlay)
    fireEvent.click(screen.getByText('CANCEL'))
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(custodianOf(KOLKHOZ_SUNRISE)).toBe(ids.ann)
  })
})
