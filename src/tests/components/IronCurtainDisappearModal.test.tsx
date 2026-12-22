// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { IronCurtainDisappearModal } from '../../components/modals/IronCurtainDisappearModal'
import { useGameStore } from '../../store/gameStore'
import { createTestProperty } from '../helpers/gameStateHelpers'

// Board spaces used below (from src/data/spaces.ts)
const CAMP_VORKUTA = 1
const CAMP_KOLYMA = 3
const KOLKHOZ_SUNRISE = 6
const KOLKHOZ_VICTORY = 9

interface Ids {
  curtain: string
  ann: string
}

function setupGame (): Ids {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ivan', piece: 'ironCurtain', isStalin: false },
    { name: 'Ann', piece: 'hammer', isStalin: false }
  ])
  const players = useGameStore.getState().players
  const curtain = players.find((p) => p.name === 'Ivan')?.id
  const ann = players.find((p) => p.name === 'Ann')?.id
  if (curtain === undefined || ann === undefined) throw new Error('players missing')
  return { curtain, ann }
}

function custodianOf (spaceId: number): string | null | undefined {
  return useGameStore.getState().properties.find((p) => p.spaceId === spaceId)?.custodianId
}

describe('IronCurtainDisappearModal', () => {
  let ids: Ids

  beforeEach(() => {
    ids = setupGame()
  })

  it('renders nothing when the Iron Curtain player does not exist', () => {
    const { container } = render(<IronCurtainDisappearModal ironCurtainPlayerId="nobody" onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('explains that nothing can disappear when every property belongs to the player', () => {
    useGameStore.setState({
      properties: [
        createTestProperty(CAMP_VORKUTA, { custodianId: ids.curtain }),
        createTestProperty(999, { custodianId: ids.ann }) // unknown space is skipped
      ]
    })
    render(<IronCurtainDisappearModal ironCurtainPlayerId={ids.curtain} onClose={vi.fn()} />)

    expect(screen.getByText('Ivan')).toBeInTheDocument()
    expect(screen.getByText(/permanent and cannot be undone/)).toBeInTheDocument()
    expect(screen.getByText('❌ No properties available to disappear')).toBeInTheDocument()
    expect(screen.queryByText('Select a property to disappear:')).not.toBeInTheDocument()
  })

  it('lists rival and State properties, naming the State when there is no living owner', () => {
    useGameStore.setState({
      properties: [
        createTestProperty(CAMP_VORKUTA, { custodianId: ids.curtain }),
        createTestProperty(CAMP_KOLYMA, { custodianId: ids.ann, collectivizationLevel: 3 }),
        createTestProperty(KOLKHOZ_SUNRISE),
        createTestProperty(KOLKHOZ_VICTORY, { custodianId: 'ghost' })
      ]
    })
    render(<IronCurtainDisappearModal ironCurtainPlayerId={ids.curtain} onClose={vi.fn()} />)

    expect(screen.getByText('Select a property to disappear:')).toBeInTheDocument()
    expect(screen.queryByText('Camp Vorkuta')).not.toBeInTheDocument()

    const kolyma = screen.getByText('Camp Kolyma').closest('button')
    expect(kolyma).toHaveTextContent('Owner: Ann')
    expect(kolyma).toHaveTextContent('₽60')
    expect(kolyma).toHaveTextContent('Collectivization Level: 3')

    const sunrise = screen.getByText('Kolkhoz Sunrise').closest('button')
    expect(sunrise).toHaveTextContent('Owner: The State')
    expect(sunrise).not.toHaveTextContent('Collectivization Level')

    expect(screen.getByText('Kolkhoz Victory').closest('button')).toHaveTextContent('Owner: The State')
  })

  it('returns the chosen property to the State and closes', () => {
    useGameStore.getState().initializeProperties()
    useGameStore.getState().setPropertyCustodian(CAMP_KOLYMA, ids.ann)
    const onClose = vi.fn()
    render(<IronCurtainDisappearModal ironCurtainPlayerId={ids.curtain} onClose={onClose} />)

    fireEvent.click(screen.getByText('Camp Kolyma'))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(custodianOf(CAMP_KOLYMA)).toBeNull()
    expect(useGameStore.getState().players.find((p) => p.id === ids.curtain)?.hasUsedIronCurtainDisappear)
      .toBe(true)
  })

  it('closes without acting on cancel or backdrop click, but not on a click inside the modal', () => {
    useGameStore.setState({ properties: [createTestProperty(CAMP_KOLYMA, { custodianId: ids.ann })] })
    const onClose = vi.fn()
    const { container } = render(<IronCurtainDisappearModal ironCurtainPlayerId={ids.curtain} onClose={onClose} />)
    const overlay = container.firstChild as HTMLElement

    fireEvent.click(overlay.firstChild as HTMLElement)
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(overlay)
    fireEvent.click(screen.getByText('CANCEL'))
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(custodianOf(CAMP_KOLYMA)).toBe(ids.ann)
  })
})
