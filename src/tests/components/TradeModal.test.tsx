// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { TradeModal } from '../../components/modals/TradeModal';
import { useGameStore } from '../../store/gameStore';
import type { TradeItems, TradeOffer } from '../../types/game';

const ANN = 'player-1';
const BEN = 'player-2';
const CAT = 'player-3';
const DAN = 'player-4';

function setUpPlayers() {
  const store = useGameStore.getState();
  store.resetGame();
  store.initializePlayers([
    { name: 'Stalin', piece: null, isStalin: true },
    { name: 'Ann', piece: 'hammer', isStalin: false },
    { name: 'Ben', piece: 'sickle', isStalin: false },
    { name: 'Cat', piece: 'tank', isStalin: false },
    { name: 'Dan', piece: 'redStar', isStalin: false },
  ]);
  store.updatePlayer(ANN, { rubles: 500 });
  store.updatePlayer(BEN, { rubles: 700 });
}

function giveProperty(playerId: string, spaceId: number, mortgaged = false) {
  const store = useGameStore.getState();
  const player = store.players.find((p) => p.id === playerId);
  if (!player) throw new Error('player missing');
  store.updatePlayer(playerId, { properties: [...player.properties, String(spaceId)] });
  store.setPropertyCustodian(spaceId, playerId);
  if (mortgaged) {
    useGameStore.setState((state) => ({
      properties: state.properties.map((p) => (p.spaceId === spaceId ? { ...p, mortgaged: true } : p)),
    }));
  }
}

function getPlayer(id: string) {
  const player = useGameStore.getState().players.find((p) => p.id === id);
  if (!player) throw new Error('player missing');
  return player;
}

function section(title: string): HTMLElement {
  const heading = screen.getByText(title);
  if (!heading.parentElement) throw new Error('section missing');
  return heading.parentElement;
}

function inputAfter(label: HTMLElement): HTMLInputElement {
  const input = label.nextElementSibling;
  if (!(input instanceof HTMLInputElement)) throw new Error('input missing');
  return input;
}

function selectPartner(id: string) {
  fireEvent.change(screen.getByRole('combobox'), { target: { value: id } });
}

const NONE: TradeItems = { rubles: 0, properties: [], gulagCards: 0, favours: 0 };

function addOffer(offering: TradeItems, requesting: TradeItems, toPlayerId = BEN): string {
  const offer: TradeOffer = {
    id: 'trade-test',
    fromPlayerId: ANN,
    toPlayerId,
    offering,
    requesting,
    status: 'pending',
    timestamp: new Date(),
  };
  useGameStore.setState({ activeTradeOffers: [offer] });
  return offer.id;
}

describe('TradeModal - guard clauses', () => {
  beforeEach(setUpPlayers);

  it('renders nothing in propose mode without a proposer', () => {
    const { container } = render(<TradeModal mode="propose" onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing in respond mode without a trade offer id', () => {
    const { container } = render(<TradeModal mode="respond" onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when the proposer does not exist', () => {
    const { container } = render(<TradeModal mode="propose" proposerId="nobody" onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing in respond mode when the trade offer is unknown', () => {
    const { container } = render(<TradeModal mode="respond" tradeOfferId="missing" onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('TradeModal - propose mode', () => {
  let alertSpy: MockInstance<typeof window.alert>;

  beforeEach(() => {
    setUpPlayers();
    alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  it('lists only eligible partners and prompts for a selection', () => {
    useGameStore.getState().updatePlayer(CAT, { isEliminated: true });
    useGameStore.getState().updatePlayer(DAN, { inGulag: true });
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);

    const options = within(screen.getByRole('combobox')).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Select player...', 'Ben (₽700)']);
    expect(screen.getByText('Select a player to start building your trade offer.')).toBeInTheDocument();
    expect(screen.queryByText('PROPOSE TRADE')).not.toBeInTheDocument();
  });

  it('closes when the backdrop is clicked but not when the modal body is clicked', () => {
    const onClose = vi.fn();
    const { container } = render(<TradeModal mode="propose" proposerId={ANN} onClose={onClose} />);

    fireEvent.click(screen.getByText('Propose Trade'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(container.firstChild as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on CANCEL without proposing', () => {
    const onClose = vi.fn();
    render(<TradeModal mode="propose" proposerId={ANN} onClose={onClose} />);
    selectPartner(BEN);

    fireEvent.click(screen.getByText('CANCEL'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
  });

  it('shows only rubles inputs when neither side has properties, cards or favours', () => {
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);

    expect(screen.getByText('Rubles: (You have: ₽500)')).toBeInTheDocument();
    expect(screen.getByText('Rubles: (They have: ₽700)')).toBeInTheDocument();
    expect(screen.queryByText('Properties:')).not.toBeInTheDocument();
    expect(screen.queryByText('Gulag Cards:')).not.toBeInTheDocument();
    expect(screen.queryByText(/Release Favours/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('spinbutton')).toHaveLength(2);
  });

  it('rejects an empty trade', () => {
    const onClose = vi.fn();
    render(<TradeModal mode="propose" proposerId={ANN} onClose={onClose} />);
    selectPartner(BEN);

    fireEvent.click(screen.getByText('PROPOSE TRADE'));

    expect(alertSpy).toHaveBeenCalledWith('Trade must include at least one item!');
    expect(onClose).not.toHaveBeenCalled();
    expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
  });

  it('rejects offering more rubles than the proposer has', () => {
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);

    fireEvent.change(inputAfter(screen.getByText('Rubles: (You have: ₽500)')), { target: { value: '600' } });
    fireEvent.click(screen.getByText('PROPOSE TRADE'));

    expect(alertSpy).toHaveBeenCalledWith('You cannot offer more rubles than you have!');
    expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
  });

  it('clamps negative and non-numeric ruble entries to zero', () => {
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);
    const offer = inputAfter(screen.getByText('Rubles: (You have: ₽500)'));
    const request = inputAfter(screen.getByText('Rubles: (They have: ₽700)'));

    fireEvent.change(offer, { target: { value: '-50' } });
    fireEvent.change(request, { target: { value: '' } });

    expect(offer.value).toBe('0');
    expect(request.value).toBe('0');
  });

  it('asks for a partner if the selection is cleared before proposing', () => {
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);
    selectPartner('');

    expect(screen.getByText('Select a player to start building your trade offer.')).toBeInTheDocument();
    expect(screen.queryByText('PROPOSE TRADE')).not.toBeInTheDocument();
  });

  it('proposes a ruble-for-ruble trade and closes', () => {
    const onClose = vi.fn();
    render(<TradeModal mode="propose" proposerId={ANN} onClose={onClose} />);
    selectPartner(BEN);

    fireEvent.change(inputAfter(screen.getByText('Rubles: (You have: ₽500)')), { target: { value: '100' } });
    fireEvent.change(inputAfter(screen.getByText('Rubles: (They have: ₽700)')), { target: { value: '50' } });
    fireEvent.click(screen.getByText('PROPOSE TRADE'));

    expect(alertSpy).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    const [offer] = useGameStore.getState().activeTradeOffers;
    expect(offer.fromPlayerId).toBe(ANN);
    expect(offer.toPlayerId).toBe(BEN);
    expect(offer.offering).toEqual({ rubles: 100, properties: [], gulagCards: 0, favours: 0 });
    expect(offer.requesting).toEqual({ rubles: 50, properties: [], gulagCards: 0, favours: 0 });
  });

  it('accepts a request-only trade', () => {
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);

    fireEvent.change(inputAfter(screen.getByText('Rubles: (They have: ₽700)')), { target: { value: '25' } });
    fireEvent.click(screen.getByText('PROPOSE TRADE'));

    expect(useGameStore.getState().activeTradeOffers[0].requesting.rubles).toBe(25);
  });

  it('lets properties be toggled on and off, excluding mortgaged ones', () => {
    giveProperty(ANN, 1);
    giveProperty(ANN, 3);
    giveProperty(ANN, 6, true);
    giveProperty(BEN, 37);
    giveProperty(BEN, 39);
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);

    const offerSection = section('You Offer:');
    const requestSection = section('You Request:');
    expect(within(offerSection).queryByText('Kolkhoz Sunrise')).not.toBeInTheDocument();

    const vorkuta = within(offerSection).getByText('Camp Vorkuta');
    const kolyma = within(offerSection).getByText('Camp Kolyma');
    fireEvent.click(vorkuta);
    fireEvent.click(kolyma);
    fireEvent.click(kolyma); // deselect again
    expect(vorkuta.className).toMatch(/selected/);
    expect(kolyma.className).not.toMatch(/selected/);

    const requested = within(requestSection).getAllByRole('button');
    expect(requested).toHaveLength(2);
    fireEvent.click(requested[0]);
    fireEvent.click(requested[1]);
    fireEvent.click(requested[1]);
    expect(requested[0].className).toMatch(/selected/);
    expect(requested[1].className).not.toMatch(/selected/);

    fireEvent.click(screen.getByText('PROPOSE TRADE'));

    const [offer] = useGameStore.getState().activeTradeOffers;
    expect(offer.offering.properties).toEqual(['1']);
    expect(offer.requesting.properties).toEqual(['37']);
  });

  it('offers and requests Gulag cards, clamped to one', () => {
    useGameStore.getState().updatePlayer(ANN, { hasFreeFromGulagCard: true });
    useGameStore.getState().updatePlayer(BEN, { hasFreeFromGulagCard: true });
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);

    const offerCard = inputAfter(within(section('You Offer:')).getByText('Gulag Cards:'));
    const requestCard = inputAfter(within(section('You Request:')).getByText('Gulag Cards:'));
    fireEvent.change(offerCard, { target: { value: '5' } });
    fireEvent.change(requestCard, { target: { value: 'x' } });
    expect(offerCard.value).toBe('1');
    expect(requestCard.value).toBe('0');
    fireEvent.change(requestCard, { target: { value: '1' } });

    // Both already hold one, and a player can hold only one card
    fireEvent.click(screen.getByText('PROPOSE TRADE'));
    expect(alertSpy).toHaveBeenCalledWith('Ben already holds a Gulag card!');

    fireEvent.change(offerCard, { target: { value: '0' } });
    fireEvent.click(screen.getByText('PROPOSE TRADE'));
    expect(alertSpy).toHaveBeenCalledWith('You already hold a Gulag card!');
    expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
  });

  it('offers a Gulag card to a partner without one', () => {
    useGameStore.getState().updatePlayer(ANN, { hasFreeFromGulagCard: true });
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);
    fireEvent.change(inputAfter(within(section('You Offer:')).getByText('Gulag Cards:')), { target: { value: '1' } });
    fireEvent.click(screen.getByText('PROPOSE TRADE'));

    expect(alertSpy).not.toHaveBeenCalled();
    expect(useGameStore.getState().activeTradeOffers[0].offering.gulagCards).toBe(1);
  });

  it('requests a Gulag card from a partner who has one when the proposer has none', () => {
    useGameStore.getState().updatePlayer(BEN, { hasFreeFromGulagCard: true });
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);
    fireEvent.change(inputAfter(within(section('You Request:')).getByText('Gulag Cards:')), { target: { value: '1' } });
    fireEvent.click(screen.getByText('PROPOSE TRADE'));

    expect(alertSpy).not.toHaveBeenCalled();
    expect(useGameStore.getState().activeTradeOffers[0].requesting.gulagCards).toBe(1);
  });

  it('rejects a partner who has been sent to the Gulag while the modal is open', () => {
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);
    fireEvent.change(inputAfter(screen.getByText(/You have:/)), { target: { value: '10' } });

    act(() => { useGameStore.getState().updatePlayer(BEN, { inGulag: true }); });
    fireEvent.click(screen.getByText('PROPOSE TRADE'));

    expect(alertSpy).toHaveBeenCalledWith('Ben can no longer trade!');
    expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
  });

  it('rejects offering a Gulag card the proposer no longer holds', () => {
    useGameStore.getState().updatePlayer(ANN, { hasFreeFromGulagCard: true });
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);

    fireEvent.change(inputAfter(within(section('You Offer:')).getByText('Gulag Cards:')), { target: { value: '1' } });
    fireEvent.click(screen.getByText('PROPOSE TRADE'));
    expect(alertSpy).not.toHaveBeenCalled();
    act(() => { useGameStore.setState({ activeTradeOffers: [] }); });

    // The card is used elsewhere while the modal is open
    act(() => { useGameStore.getState().updatePlayer(ANN, { hasFreeFromGulagCard: false }); });
    fireEvent.click(screen.getByText('PROPOSE TRADE'));

    expect(alertSpy).toHaveBeenCalledWith('You do not have enough Gulag cards!');
    expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
  });

  it('offers and requests the release of favours owed between the two players', () => {
    useGameStore.getState().updatePlayer(ANN, { owesFavourTo: [BEN, BEN, CAT] });
    useGameStore.getState().updatePlayer(BEN, { owesFavourTo: [ANN] });
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);

    const offerFavours = inputAfter(screen.getByText(/Release Favours: \(You owe 2\)/));
    const requestFavours = inputAfter(screen.getByText(/Release Favours: \(They owe you 1\)/));
    fireEvent.change(offerFavours, { target: { value: '9' } });
    fireEvent.change(requestFavours, { target: { value: '9' } });
    expect(offerFavours.value).toBe('2');
    expect(requestFavours.value).toBe('1');
    fireEvent.change(requestFavours, { target: { value: '' } });
    fireEvent.change(offerFavours, { target: { value: '' } });
    expect(requestFavours.value).toBe('0');
    fireEvent.change(offerFavours, { target: { value: '1' } });
    fireEvent.change(requestFavours, { target: { value: '1' } });

    fireEvent.click(screen.getByText('PROPOSE TRADE'));

    const [offer] = useGameStore.getState().activeTradeOffers;
    expect(offer.offering.favours).toBe(1);
    expect(offer.requesting.favours).toBe(1);
  });

  it('rejects releasing more favours than the proposer still owes', () => {
    useGameStore.getState().updatePlayer(ANN, { owesFavourTo: [BEN] });
    render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
    selectPartner(BEN);

    fireEvent.change(inputAfter(screen.getByText(/Release Favours: \(You owe 1\)/)), { target: { value: '1' } });
    // The favour is settled elsewhere while the modal is open
    act(() => { useGameStore.getState().updatePlayer(ANN, { owesFavourTo: [] }); });
    fireEvent.click(screen.getByText('PROPOSE TRADE'));

    expect(alertSpy).toHaveBeenCalledWith('You only owe 0 favour(s) to this player!');
    expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
  });

  describe('requesting side (#352)', () => {
    const requestRubles = () => inputAfter(screen.getByText(/They have:/));

    it('starts the request afresh when the partner changes', () => {
      // Ben owes Ann 2 favours, Ann owes Ben 1, and Ben has a property and a Gulag card
      useGameStore.getState().updatePlayer(BEN, { owesFavourTo: [ANN, ANN], hasFreeFromGulagCard: true });
      useGameStore.getState().updatePlayer(ANN, { owesFavourTo: [BEN] });
      giveProperty(BEN, 6);
      render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
      selectPartner(BEN);

      fireEvent.change(requestRubles(), { target: { value: '300' } });
      fireEvent.click(within(section('You Request:')).getByText('Kolkhoz Sunrise'));
      fireEvent.change(inputAfter(within(section('You Request:')).getByText('Gulag Cards:')), { target: { value: '1' } });
      fireEvent.change(inputAfter(screen.getByText(/They owe you 2/)), { target: { value: '2' } });
      fireEvent.change(inputAfter(screen.getByText(/You owe 1/)), { target: { value: '1' } });

      selectPartner(CAT);
      expect(requestRubles().value).toBe('0');
      fireEvent.change(inputAfter(screen.getByText(/You have:/)), { target: { value: '10' } });
      fireEvent.click(screen.getByText('PROPOSE TRADE'));

      expect(alertSpy).not.toHaveBeenCalled();
      const [offer] = useGameStore.getState().activeTradeOffers;
      expect(offer.toPlayerId).toBe(CAT);
      expect(offer.offering).toEqual({ ...NONE, rubles: 10 });
      expect(offer.requesting).toEqual(NONE);
    });

    it('rejects requesting more rubles than the partner has', () => {
      render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
      selectPartner(BEN);

      fireEvent.change(requestRubles(), { target: { value: '701' } });
      fireEvent.click(screen.getByText('PROPOSE TRADE'));

      expect(alertSpy).toHaveBeenCalledWith('Ben only has ₽700!');
      expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
    });

    it('rejects requesting a Gulag card the partner no longer holds', () => {
      useGameStore.getState().updatePlayer(BEN, { hasFreeFromGulagCard: true });
      render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
      selectPartner(BEN);

      fireEvent.change(inputAfter(within(section('You Request:')).getByText('Gulag Cards:')), { target: { value: '1' } });
      // The card is used elsewhere while the modal is open
      act(() => { useGameStore.getState().updatePlayer(BEN, { hasFreeFromGulagCard: false }); });
      fireEvent.click(screen.getByText('PROPOSE TRADE'));

      expect(alertSpy).toHaveBeenCalledWith('Ben does not have a Gulag card!');
      expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
    });

    it('rejects releasing more favours than the partner still owes', () => {
      useGameStore.getState().updatePlayer(BEN, { owesFavourTo: [ANN] });
      render(<TradeModal mode="propose" proposerId={ANN} onClose={vi.fn()} />);
      selectPartner(BEN);

      fireEvent.change(inputAfter(screen.getByText(/They owe you 1/)), { target: { value: '1' } });
      // The favour is settled elsewhere while the modal is open
      act(() => { useGameStore.getState().updatePlayer(BEN, { owesFavourTo: [] }); });
      fireEvent.click(screen.getByText('PROPOSE TRADE'));

      expect(alertSpy).toHaveBeenCalledWith('Ben only owes you 0 favour(s)!');
      expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
    });
  });
});

describe('TradeModal - respond mode', () => {
  beforeEach(setUpPlayers);

  it('lists everything on both sides with singular labels', () => {
    giveProperty(ANN, 1);
    giveProperty(BEN, 37);
    const id = addOffer(
      { rubles: 100, properties: ['1'], gulagCards: 1, favours: 1 },
      { rubles: 50, properties: ['37'], gulagCards: 1, favours: 1 },
    );
    render(<TradeModal mode="respond" tradeOfferId={id} onClose={vi.fn()} />);

    expect(screen.getByText('Trade Offer')).toBeInTheDocument();
    expect(screen.getByText('Ann Offers:')).toBeInTheDocument();
    expect(screen.getByText('Ben Gives:')).toBeInTheDocument();
    expect(screen.getByText('💰 ₽100')).toBeInTheDocument();
    expect(screen.getByText('💰 ₽50')).toBeInTheDocument();
    expect(screen.getByText('🏭 Camp Vorkuta')).toBeInTheDocument();
    expect(screen.getByText("🏭 Lenin's Mausoleum")).toBeInTheDocument();
    expect(screen.getAllByText('🎫 1 Gulag Card')).toHaveLength(2);
    expect(screen.getAllByText('🤝 1 Favour Released')).toHaveLength(2);
    expect(screen.queryByText('Nothing')).not.toBeInTheDocument();
  });

  it('uses plural labels and falls back for unknown properties', () => {
    const id = addOffer(
      { rubles: 0, properties: ['999'], gulagCards: 2, favours: 3 },
      { rubles: 0, properties: ['998'], gulagCards: 2, favours: 2 },
    );
    render(<TradeModal mode="respond" tradeOfferId={id} onClose={vi.fn()} />);

    expect(screen.getByText('🏭 Property 999')).toBeInTheDocument();
    expect(screen.getByText('🏭 Property 998')).toBeInTheDocument();
    expect(screen.getAllByText('🎫 2 Gulag Cards')).toHaveLength(2);
    expect(screen.getByText('🤝 3 Favours Released')).toBeInTheDocument();
    expect(screen.getByText('🤝 2 Favours Released')).toBeInTheDocument();
  });

  it('shows Nothing for an empty side', () => {
    const id = addOffer(NONE, NONE);
    render(<TradeModal mode="respond" tradeOfferId={id} onClose={vi.fn()} />);

    expect(screen.getAllByText('Nothing')).toHaveLength(2);
  });

  it('still renders when the receiving player has gone', () => {
    const id = addOffer(NONE, { ...NONE, rubles: 10 }, 'ghost');
    render(<TradeModal mode="respond" tradeOfferId={id} onClose={vi.fn()} />);

    expect(screen.getByText('Ann Offers:')).toBeInTheDocument();
    expect(screen.getByText('Gives:', { exact: false })).toBeInTheDocument();
  });

  it('accepts the trade, applying it and closing', () => {
    const onClose = vi.fn();
    const id = addOffer({ ...NONE, rubles: 100 }, NONE);
    render(<TradeModal mode="respond" tradeOfferId={id} onClose={onClose} />);

    fireEvent.click(screen.getByText('ACCEPT TRADE'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
    expect(getPlayer(ANN).rubles).toBe(400);
    expect(getPlayer(BEN).rubles).toBe(800);
  });

  it('tells the player when the offer has gone stale, and closes (#351)', () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    try {
      const onClose = vi.fn();
      // Ann offers more than she now has
      const id = addOffer({ ...NONE, rubles: 600 }, NONE);
      render(<TradeModal mode="respond" tradeOfferId={id} onClose={onClose} />);

      fireEvent.click(screen.getByText('ACCEPT TRADE'));

      expect(alertSpy).toHaveBeenCalledWith('The trade was cancelled. Ann no longer has ₽600.');
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
      expect(getPlayer(ANN).rubles).toBe(500);
      expect(getPlayer(BEN).rubles).toBe(700);
    } finally {
      alertSpy.mockRestore();
    }
  });

  it('rejects the trade without moving anything and closes', () => {
    const onClose = vi.fn();
    const id = addOffer({ ...NONE, rubles: 100 }, NONE);
    render(<TradeModal mode="respond" tradeOfferId={id} onClose={onClose} />);

    fireEvent.click(screen.getByText('REJECT TRADE'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().activeTradeOffers).toHaveLength(0);
    expect(getPlayer(ANN).rubles).toBe(500);
    expect(getPlayer(BEN).rubles).toBe(700);
  });

  it('does not close when the backdrop is clicked', () => {
    const onClose = vi.fn();
    const id = addOffer({ ...NONE, rubles: 100 }, NONE);
    const { container } = render(<TradeModal mode="respond" tradeOfferId={id} onClose={onClose} />);

    fireEvent.click(container.firstChild as HTMLElement);
    fireEvent.click(screen.getByText('Trade Offer'));

    expect(onClose).not.toHaveBeenCalled();
    expect(useGameStore.getState().activeTradeOffers).toHaveLength(1);
  });
});
