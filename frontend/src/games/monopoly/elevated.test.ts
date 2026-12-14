// The elevated plates: the auction and the drawn card dialog. Pure models in
// their own textures, like the trade plate.

import { describe, expect, it } from 'vitest'
import type { MatchSeatRosterEntry } from '../matchRoster'
import type { MatchState } from '../registry'
import { AUCTION_SIZE, CARD_SIZE, buildAuction, buildCard } from './elevated'
import { pressedCommand } from './three/consolePick'
import type { MonopolyAction, MonopolyPlayer, MonopolyView } from './view'

const roster: MatchSeatRosterEntry[] = [
  { seat_id: 'seat-0', index: 0, display_name: 'Ana', game_marker: 'sombrero', game_marker_label: 'Sombrero' },
  { seat_id: 'seat-1', index: 1, display_name: 'Beto', game_marker: 'perro', game_marker_label: 'Perro' },
]

function player(seat: string, overrides: Partial<MonopolyPlayer> = {}): MonopolyPlayer {
  return {
    seat,
    cash: 1500,
    position: 0,
    properties: [],
    in_jail: false,
    jail_turns: 0,
    jail_cards: 0,
    eliminated: false,
    ...overrides,
  }
}

function matchWith(overrides: Partial<MonopolyView> = {}): MatchState<MonopolyView> {
  const view: MonopolyView = {
    finished: false,
    winner: null,
    phase: 'awaiting_bid',
    turn: 'seat-0',
    players: [player('seat-0'), player('seat-1')],
    owners: {},
    last_roll: null,
    rolls: [],
    pending: null,
    decks: null,
    last_card: null,
    buildings: {},
    mortgaged: {},
    bank: null,
    debt: null,
    auction: null,
    offers: [],
    actions: [],
    you: 'seat-0',
    ...overrides,
  }
  return { matchRef: 'match-1', seatIndex: 0, version: 3, roster, view }
}

const bid: MonopolyAction = { name: 'bid', prompt: 'Pujá', options: ['121', '130', '170'], freeform: false }
const pass: MonopolyAction = { name: 'pass', prompt: 'Pasá la subasta.', options: [], freeform: false }

const auctionRow = (index: number) => ({ x: 16, y: 212 + index * 36, width: 480, height: 32 })
const cardRow = (index: number) => ({ x: 16, y: 132 + index * 36, width: 480, height: 32 })

describe('buildAuction, the elevated auction plate', () => {
  const open = matchWith({
    auction: { space: 3, high_bid: 120, high_bidder: 'seat-0', waiting_for: ['seat-1'] },
    actions: [bid, pass],
  })

  it('prints the auction lines and one row per bid step plus pass', () => {
    expect(buildAuction(open, false)?.surfaces[0]).toEqual({
      id: 'dialog',
      rect: { x: 0, y: 0, width: 512, height: 448 },
      lines: [
        { text: 'Subasta', role: 'title' },
        { text: 'Casilla: Avenida Báltica', role: 'body' },
        { text: 'Puja más alta: $120', role: 'body' },
        { text: 'Mayor postor: Ana (tú)', role: 'body' },
        { text: 'Esperando la puja de Beto.', role: 'body' },
      ],
      actions: [
        { id: 'bid:121', label: 'Pujá: $121', enabled: true, rect: auctionRow(0) },
        { id: 'bid:130', label: 'Pujá: $130', enabled: true, rect: auctionRow(1) },
        { id: 'bid:170', label: 'Pujá: $170', enabled: true, rect: auctionRow(2) },
        { id: 'pass', label: 'Pasá la subasta.', enabled: true, rect: auctionRow(3) },
      ],
    })
  })

  it('prints no plate while no auction is open', () => {
    expect(buildAuction(matchWith(), false)).toBeNull()
  })

  it('prints the no-bid line and no bidder line before any bid', () => {
    const plate = buildAuction(
      matchWith({
        auction: { space: 1, high_bid: 0, high_bidder: null, waiting_for: [] },
        actions: [bid, pass],
      }),
      false,
    )?.surfaces[0]

    expect(plate?.lines).toEqual([
      { text: 'Subasta', role: 'title' },
      { text: 'Casilla: Avenida Mediterráneo', role: 'body' },
      { text: 'Puja más alta: Todavía no hay pujas.', role: 'body' },
      { text: 'No queda nadie por pujar.', role: 'body' },
    ])
  })

  it('greys every row while busy', () => {
    const plate = buildAuction(open, true)?.surfaces[0]

    expect(plate?.actions.every((action) => !action.enabled)).toBe(true)
  })

  it('cuts the rows at six and ends with an ellipsis row', () => {
    const many: MonopolyAction = { name: 'bid', prompt: 'Pujá', options: ['1', '2', '3', '4', '5', '6', '7'], freeform: false }
    const plate = buildAuction(matchWith({ auction: { space: 3, high_bid: 0, high_bidder: null, waiting_for: [] }, actions: [many, pass] }), false)?.surfaces[0]

    expect(plate?.actions).toHaveLength(6)
    expect(plate?.actions[5]).toEqual({ id: 'more', label: '…', enabled: false, rect: auctionRow(5) })
  })
})

describe('buildCard, the elevated card dialog plate', () => {
  const accept: MonopolyAction = { name: 'confirm_card', prompt: 'Aceptá la carta.', options: [], freeform: false }
  const drawn = matchWith({
    pending: { kind: 'card', deck: 'chance', id: '13', title: 'Multa por exceso de velocidad: $15.' },
    actions: [accept],
  })

  it('prints the deck, the card title and the accept row', () => {
    expect(buildCard(drawn, false)?.surfaces[0]).toEqual({
      id: 'dialog',
      rect: { x: 0, y: 0, width: 512, height: 256 },
      lines: [
        { text: 'Suerte', role: 'label' },
        { text: 'Multa por exceso de velocidad: $15.', role: 'title' },
      ],
      actions: [
        { id: 'confirm_card', label: 'Aceptá la carta.', enabled: true, rect: cardRow(0) },
      ],
    })
  })

  it('prints no plate without a pending card or without confirm_card', () => {
    expect(buildCard(matchWith({ actions: [accept] }), false)).toBeNull()
    expect(
      buildCard(matchWith({ pending: { kind: 'card', deck: 'chance', id: '13', title: 'x' } }), false),
    ).toBeNull()
  })

  it('greys the accept row while busy', () => {
    const plate = buildCard(drawn, true)?.surfaces[0]

    expect(plate?.actions).toEqual([
      { id: 'confirm_card', label: 'Aceptá la carta.', enabled: false, rect: cardRow(0) },
    ])
  })
})

describe('pressedCommand, what a press on an elevated plate submits', () => {
  const uvOf = (x: number, y: number, size: { width: number; height: number }) => ({
    x: x / size.width,
    y: 1 - y / size.height,
  })
  const auctionMatch = matchWith({
    auction: { space: 3, high_bid: 120, high_bidder: 'seat-0', waiting_for: ['seat-1'] },
    actions: [bid, pass],
  })
  const drawnMatch = matchWith({
    pending: { kind: 'card', deck: 'chance', id: '13', title: 'Multa por exceso de velocidad: $15.' },
    actions: [{ name: 'confirm_card', prompt: 'Aceptá la carta.', options: [], freeform: false }],
  })

  it('submits a bid step, pass and the card accept from their rows', () => {
    const auction = buildAuction(auctionMatch, false)
    const card = buildCard(drawnMatch, false)
    if (auction === null || card === null) throw new Error('expected both plates')

    expect(pressedCommand(auction, uvOf(256, 212 + 36 + 16, AUCTION_SIZE), AUCTION_SIZE)).toEqual({
      name: 'bid',
      value: '130',
    })
    expect(
      pressedCommand(auction, uvOf(256, 212 + 3 * 36 + 16, AUCTION_SIZE), AUCTION_SIZE),
    ).toEqual({ name: 'pass', value: null })
    expect(pressedCommand(card, uvOf(256, 132 + 16, CARD_SIZE), CARD_SIZE)).toEqual({
      name: 'confirm_card',
      value: null,
    })
  })

  it('submits nothing when the row is disabled', () => {
    const card = buildCard(drawnMatch, true)
    if (card === null) throw new Error('expected the card plate')

    expect(pressedCommand(card, uvOf(256, 148, CARD_SIZE), CARD_SIZE)).toBeNull()
  })
})
