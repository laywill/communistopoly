// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DenounceModal } from '../../components/modals/DenounceModal';
import { useGameStore } from '../../store/gameStore';

// Stalin is player-0. Ann (player-1) is the accuser throughout.
const ANN = 'player-1';
const BEN = 'player-2';
const CAT = 'player-3';
const DAN = 'player-4';

function setUpGame() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'sickle', isStalin: false },
    { name: 'Ben', piece: 'vodkaBottle', isStalin: false },
    { name: 'Cat', piece: 'statueOfLenin', isStalin: false },
    { name: 'Dan', piece: 'ironCurtain', isStalin: false },
  ]);
  useGameStore.setState({ gamePhase: 'playing' });
}

function renderModal(onClose = vi.fn()) {
  render(<DenounceModal accuserId={ANN} onClose={onClose} />);
  return onClose;
}

function fileButton() {
  return screen.getByRole('button', { name: 'FILE DENOUNCEMENT' });
}

function chooseCrime(value: string) {
  fireEvent.change(screen.getByLabelText('Select Crime:'), { target: { value } });
}

describe('DenounceModal - who can denounce', () => {
  beforeEach(setUpGame);

  it('renders nothing for an accuser who is not in the game', () => {
    const { container } = render(<DenounceModal accuserId="ghost" onClose={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('refuses a second denouncement in the same round and offers only Close', () => {
    useGameStore.getState().initiateDenouncement(ANN, BEN, 'Hoarding resources');
    useGameStore.setState({ activeTribunal: null });
    const onClose = renderModal();

    expect(screen.getByText('⚠️ CANNOT DENOUNCE')).toBeInTheDocument();
    expect(screen.getByText('You may only denounce once per round (unless Commissar+)')).toBeInTheDocument();
    expect(screen.queryByText('Select Comrade to Accuse:')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('DenounceModal - eligible targets', () => {
  beforeEach(setUpGame);

  it('lists only free, living comrades the accuser may denounce, with their details', () => {
    useGameStore.getState().updatePlayer(DAN, { inGulag: true });
    useGameStore.getState().updatePlayer(BEN, { rank: 'commissar', rubles: 820, properties: ['1'] });
    renderModal();

    expect(screen.getByText('Ben')).toBeInTheDocument();
    expect(screen.getByText('Rank: Commissar • ₽820 • Props: 1')).toBeInTheDocument();
    expect(screen.getByText('Cat')).toBeInTheDocument();
    expect(screen.queryByText('Dan')).not.toBeInTheDocument();
    expect(screen.queryByText('Stalin')).not.toBeInTheDocument();
    expect(screen.queryByText('Ann')).not.toBeInTheDocument();
  });

  it('hides a Statue of Lenin holder who outranks the accuser', () => {
    useGameStore.getState().updatePlayer(CAT, { rank: 'partyMember' });
    renderModal();

    expect(screen.getByText('Ben')).toBeInTheDocument();
    expect(screen.queryByText('Cat')).not.toBeInTheDocument();
  });

  it('explains when nobody can be denounced, naming any protected comrades', () => {
    useGameStore.getState().updatePlayer(BEN, { isEliminated: true });
    useGameStore.getState().updatePlayer(DAN, { inGulag: true });
    useGameStore.getState().updatePlayer(CAT, { rank: 'partyMember' });
    const onClose = renderModal();

    expect(screen.getByText('No eligible comrades to denounce at this time.')).toBeInTheDocument();
    expect(screen.getByText('🗿 PROTECTED COMRADES')).toBeInTheDocument();
    expect(screen.getByText(/Cat's Statue of Lenin protects from denouncement by lower ranks/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('omits the protected list when nobody is protected', () => {
    useGameStore.getState().updatePlayer(BEN, { isEliminated: true });
    useGameStore.getState().updatePlayer(CAT, { inGulag: true });
    useGameStore.getState().updatePlayer(DAN, { inGulag: true });
    renderModal();

    expect(screen.getByText('No eligible comrades to denounce at this time.')).toBeInTheDocument();
    expect(screen.queryByText('🗿 PROTECTED COMRADES')).not.toBeInTheDocument();
  });
});

describe('DenounceModal - filing a denouncement', () => {
  beforeEach(setUpGame);

  it('needs both a target and a crime before it can be filed', () => {
    renderModal();

    expect(fileButton()).toBeDisabled();
    fireEvent.click(screen.getByText('Ben'));
    expect(screen.getByText('✓')).toBeInTheDocument();
    expect(fileButton()).toBeDisabled();
    expect(screen.queryByText('Preview:')).not.toBeInTheDocument();

    chooseCrime('hoarding');
    expect(fileButton()).toBeEnabled();
  });

  it('enables filing when the crime is chosen before the target', () => {
    renderModal();

    chooseCrime('youKnow');
    expect(fileButton()).toBeDisabled();
    fireEvent.click(screen.getByText('Cat'));
    expect(fileButton()).toBeEnabled();
  });

  it('previews and files a predefined crime, opening a tribunal', () => {
    const onClose = renderModal();

    fireEvent.click(screen.getByText('Ben'));
    chooseCrime('tooSuccessful');
    expect(screen.getByText('"I denounce Ben for: Being too successful"')).toBeInTheDocument();
    fireEvent.click(fileButton());

    const tribunal = useGameStore.getState().activeTribunal;
    expect(tribunal?.accuserId).toBe(ANN);
    expect(tribunal?.accusedId).toBe(BEN);
    expect(tribunal?.crime).toBe('Being too successful');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks for a description of a custom crime and counts its characters', () => {
    renderModal();

    fireEvent.click(screen.getByText('Ben'));
    chooseCrime('custom');
    const textarea = screen.getByLabelText('Describe the Crime:');
    expect(screen.getByText('0/200 characters')).toBeInTheDocument();
    expect(fileButton()).toBeDisabled();

    fireEvent.change(textarea, { target: { value: '   ' } });
    expect(screen.getByText('3/200 characters')).toBeInTheDocument();
    expect(fileButton()).toBeDisabled();

    fireEvent.change(textarea, { target: { value: 'Whistling Western tunes' } });
    expect(fileButton()).toBeEnabled();
    expect(screen.getByText('"I denounce Ben for: Whistling Western tunes"')).toBeInTheDocument();
  });

  it('files a custom crime with the text as written', () => {
    const onClose = renderModal();

    fireEvent.click(screen.getByText('Cat'));
    chooseCrime('custom');
    fireEvent.change(screen.getByLabelText('Describe the Crime:'), { target: { value: 'Owning a cat' } });
    fireEvent.click(fileButton());

    expect(useGameStore.getState().activeTribunal?.crime).toBe('Owning a cat');
    expect(useGameStore.getState().activeTribunal?.accusedId).toBe(CAT);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('hides the custom box again when a predefined crime is chosen', () => {
    renderModal();

    chooseCrime('custom');
    expect(screen.getByLabelText('Describe the Crime:')).toBeInTheDocument();
    chooseCrime('suspicious');
    expect(screen.queryByLabelText('Describe the Crime:')).not.toBeInTheDocument();
  });

  it('cancels without opening a tribunal', () => {
    const onClose = renderModal();

    fireEvent.click(screen.getByText('Ben'));
    chooseCrime('hoarding');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().activeTribunal).toBeNull();
  });

  it('lets a Commissar denounce again in the same round', () => {
    useGameStore.getState().updatePlayer(ANN, { rank: 'commissar' });
    useGameStore.getState().initiateDenouncement(ANN, BEN, 'Hoarding resources');
    useGameStore.setState({ activeTribunal: null });
    renderModal();

    expect(screen.queryByText('⚠️ CANNOT DENOUNCE')).not.toBeInTheDocument();
    expect(screen.getByText('Select Comrade to Accuse:')).toBeInTheDocument();
  });
});
