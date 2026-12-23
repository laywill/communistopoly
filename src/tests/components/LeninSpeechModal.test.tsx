// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { LeninSpeechModal } from '../../components/modals/LeninSpeechModal'
import { useGameStore } from '../../store/gameStore'

interface Ids {
  lenin: string
  ann: string
  ben: string
  cat: string
}

function setupGame (): Ids {
  const store = useGameStore.getState()
  store.resetGame()
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Lena', piece: 'statueOfLenin', isStalin: false },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
    { name: 'Cat', piece: 'tank', isStalin: false }
  ])
  const byName = (name: string): string => {
    const player = useGameStore.getState().players.find((p) => p.name === name)
    if (!player) throw new Error(`player ${name} missing`)
    return player.id
  }
  const ids: Ids = { lenin: byName('Lena'), ann: byName('Ann'), ben: byName('Ben'), cat: byName('Cat') }
  const { updatePlayer } = useGameStore.getState()
  updatePlayer(ids.lenin, { rubles: 1000 })
  updatePlayer(ids.ann, { rubles: 500 })
  updatePlayer(ids.ben, { rubles: 40 })
  updatePlayer(ids.cat, { isEliminated: true })
  return ids
}

function rubles (id: string): number | undefined {
  return useGameStore.getState().players.find((p) => p.id === id)?.rubles
}

describe('LeninSpeechModal', () => {
  let ids: Ids

  beforeEach(() => {
    ids = setupGame()
  })

  it('renders nothing when the Lenin player does not exist', () => {
    const { container } = render(<LeninSpeechModal leninPlayerId="nobody" onClose={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the instructions and lets the player cancel before speaking', () => {
    const onClose = vi.fn()
    render(<LeninSpeechModal leninPlayerId={ids.lenin} onClose={onClose} />)

    expect(screen.getByText('Lena')).toBeInTheDocument()
    expect(screen.getByText('Ready to address the comrades?')).toBeInTheDocument()

    fireEvent.click(screen.getByText('CANCEL'))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(useGameStore.getState().players.find((p) => p.id === ids.lenin)?.hasUsedLeninSpeech).toBe(false)
  })

  it('closes when the backdrop is clicked before the speech, but not when the modal body is', () => {
    const onClose = vi.fn()
    const { container } = render(<LeninSpeechModal leninPlayerId={ids.lenin} onClose={onClose} />)
    const overlay = container.firstChild as HTMLElement

    fireEvent.click(overlay.firstChild as HTMLElement)
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(overlay)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('does not close on backdrop click once the speech has been given', () => {
    const onClose = vi.fn()
    const { container } = render(<LeninSpeechModal leninPlayerId={ids.lenin} onClose={onClose} />)
    fireEvent.click(screen.getByText('🗿 GIVE SPEECH'))

    fireEvent.click(container.firstChild as HTMLElement)
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.queryByText('CANCEL')).not.toBeInTheDocument()
  })

  it('lists only living, non-Stalin comrades other than Lenin, with what each can pay', () => {
    render(<LeninSpeechModal leninPlayerId={ids.lenin} onClose={vi.fn()} />)
    fireEvent.click(screen.getByText('🗿 GIVE SPEECH'))

    expect(screen.getByText(/has given their inspiring speech/)).toBeInTheDocument()
    expect(screen.getByText('Ann').closest('button')).toHaveTextContent('₽100')
    expect(screen.getByText('Ben').closest('button')).toHaveTextContent('₽40')
    expect(screen.queryByText('Cat')).not.toBeInTheDocument()
    expect(screen.queryByText('Stalin')).not.toBeInTheDocument()
    expect(screen.queryByText('Lena')).toBeInTheDocument() // only in the speech heading
    expect(screen.getAllByRole('button')).toHaveLength(3) // Ann, Ben, COMPLETE SPEECH
  })

  it('keeps COMPLETE SPEECH disabled until an applauder is chosen', () => {
    render(<LeninSpeechModal leninPlayerId={ids.lenin} onClose={vi.fn()} />)
    fireEvent.click(screen.getByText('🗿 GIVE SPEECH'))

    expect(screen.getByText('COMPLETE SPEECH')).toBeDisabled()
    expect(screen.queryByText(/Total collection/)).not.toBeInTheDocument()
  })

  it('summarises the collection with singular and plural wording, and toggles selection off', () => {
    render(<LeninSpeechModal leninPlayerId={ids.lenin} onClose={vi.fn()} />)
    fireEvent.click(screen.getByText('🗿 GIVE SPEECH'))

    fireEvent.click(screen.getByText('Ann'))
    expect(screen.getByText(/Total collection/)).toHaveTextContent('Total collection: ₽100 from 1 applauder')
    expect(screen.getByText(/Total collection/)).not.toHaveTextContent('applauders')
    expect(screen.getByText('Ann').closest('button')).toHaveTextContent('✓')
    expect(screen.getByText('COMPLETE SPEECH')).toBeEnabled()

    fireEvent.click(screen.getByText('Ben'))
    expect(screen.getByText(/Total collection/)).toHaveTextContent('Total collection: ₽140 from 2 applauders')

    fireEvent.click(screen.getByText('Ann'))
    expect(screen.getByText(/Total collection/)).toHaveTextContent('Total collection: ₽40 from 1 applauder')
    expect(screen.getByText('Ann').closest('button')).not.toHaveTextContent('✓')
  })

  it('ignores a selected applauder who has since left the game when totalling', () => {
    render(<LeninSpeechModal leninPlayerId={ids.lenin} onClose={vi.fn()} />)
    fireEvent.click(screen.getByText('🗿 GIVE SPEECH'))
    fireEvent.click(screen.getByText('Ann'))
    fireEvent.click(screen.getByText('Ben'))

    // Remove Ben from the store entirely while he is still selected
    act(() => {
      useGameStore.setState({ players: useGameStore.getState().players.filter((p) => p.id !== ids.ben) })
    })

    expect(screen.getByText(/Total collection/)).toHaveTextContent('Total collection: ₽100')
  })

  it('collects from the chosen applauders and closes on completion', () => {
    const onClose = vi.fn()
    render(<LeninSpeechModal leninPlayerId={ids.lenin} onClose={onClose} />)
    fireEvent.click(screen.getByText('🗿 GIVE SPEECH'))
    fireEvent.click(screen.getByText('Ann'))
    fireEvent.click(screen.getByText('Ben'))

    fireEvent.click(screen.getByText('COMPLETE SPEECH'))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(rubles(ids.ann)).toBe(400)
    expect(rubles(ids.ben)).toBe(0)
    expect(rubles(ids.lenin)).toBe(1140)
    expect(useGameStore.getState().players.find((p) => p.id === ids.lenin)?.hasUsedLeninSpeech).toBe(true)
  })
})
