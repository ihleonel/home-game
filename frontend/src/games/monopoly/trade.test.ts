// The trade plate: the elevated console surface that prints the negotiation
// form as rows. Pure and free of React, like the rest of the console model.

import { describe, expect, it } from 'vitest'
import type { MatchSeatRosterEntry } from '../matchRoster'
import type { MatchState } from '../registry'
import { pressedTrade } from './three/consolePick'
import {
  EMPTY_TRADE_DRAFT,
  applyTradePress,
  buildTrade,
  nextReceiver,
  tradeCandidates,
} from './trade'
import type { MonopolyTradeDraft } from './trade'
import type { MonopolyPlayer, MonopolyView } from './view'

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

function matchWith(players: MonopolyPlayer[]): MatchState<MonopolyView> {
  const view: MonopolyView = {
    finished: false,
    winner: null,
    phase: 'awaiting_roll',
    turn: 'seat-0',
    players,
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
  }
  return { matchRef: 'match-1', seatIndex: 0, version: 3, roster, view }
}

const MATCH = matchWith([
  player('seat-0', { properties: [1] }),
  player('seat-1', { properties: [5] }),
])

const row = (index: number) => ({ x: 16, y: 160 + index * 36, width: 480, height: 32 })

function plateOf(
  trade: MonopolyTradeDraft = EMPTY_TRADE_DRAFT,
  match: MatchState<MonopolyView> = MATCH,
  busy = false,
) {
  return buildTrade(match, trade, busy).surfaces[0]
}

describe('buildTrade, the elevated trade plate', () => {
  it('prints the empty form with its receiver, cash and two buttons', () => {
    expect(plateOf()).toEqual({
      id: 'dialog',
      rect: { x: 0, y: 0, width: 512, height: 512 },
      lines: [
        { text: 'Comercio', role: 'title' },
        { text: 'Elegí un receptor para ver sus propiedades.', role: 'body' },
      ],
      actions: [
        { id: 'trade:receiver', label: 'Receptor: Elegí un asiento', enabled: true, rect: row(0) },
        {
          id: 'trade:give:1',
          label: 'Entregar: Avenida Mediterráneo',
          enabled: true,
          rect: row(1),
        },
        { id: 'trade:cash:give', label: 'Efectivo que entregás: 0', enabled: true, rect: row(2) },
        { id: 'trade:cash:want', label: 'Efectivo que pedís: 0', enabled: true, rect: row(3) },
        { id: 'trade:send', label: 'Proponer el trato', enabled: false, rect: row(4) },
        { id: 'trade:close', label: 'Cerrar', enabled: true, rect: row(5) },
      ],
    })
  })

  it('marks the chosen receiver and every property included on each side', () => {
    const plate = plateOf({ ...EMPTY_TRADE_DRAFT, receiver: 'seat-1', give: [1], want: [5], giveCash: 100, wantCash: 20 })

    expect(plate.lines).toEqual([{ text: 'Comercio', role: 'title' }])
    expect(plate.actions.map((action) => [action.id, action.label, action.enabled])).toEqual([
      ['trade:receiver', 'Receptor: Beto', true],
      ['trade:give:1', 'Entregar: Avenida Mediterráneo ✓', true],
      ['trade:want:5', 'Pedir: Ferrocarril Reading ✓', true],
      ['trade:cash:give', 'Efectivo que entregás: 100', true],
      ['trade:cash:want', 'Efectivo que pedís: 20', true],
      ['trade:send', 'Proponer el trato', true],
      ['trade:close', 'Cerrar', true],
    ])
  })

  it('explains an empty estate and an empty receiver estate', () => {
    const plate = plateOf(
      { ...EMPTY_TRADE_DRAFT, receiver: 'seat-1' },
      matchWith([player('seat-0'), player('seat-1')]),
    )

    expect(plate.lines).toEqual([
      { text: 'Comercio', role: 'title' },
      { text: 'No tenés propiedades para entregar.', role: 'body' },
      { text: 'Ese asiento no tiene propiedades.', role: 'body' },
    ])
    expect(plate.actions.some((action) => action.id.startsWith('trade:want:'))).toBe(false)
  })

  it('greys every row while busy except closing the plate', () => {
    const plate = plateOf({ ...EMPTY_TRADE_DRAFT, receiver: 'seat-1' }, MATCH, true)

    expect(plate.actions.map((action) => [action.id, action.enabled])).toEqual([
      ['trade:receiver', false],
      ['trade:give:1', false],
      ['trade:want:5', false],
      ['trade:cash:give', false],
      ['trade:cash:want', false],
      ['trade:send', false],
      ['trade:close', true],
    ])
  })

  it('cuts the rows at nine and ends with an ellipsis row', () => {
    const plate = plateOf(
      { ...EMPTY_TRADE_DRAFT, receiver: 'seat-1' },
      matchWith([
        player('seat-0', { properties: [1, 3, 5, 6, 8, 9, 11] }),
        player('seat-1', { properties: [12, 13, 14] }),
      ]),
    )

    expect(plate.actions).toHaveLength(9)
    expect(plate.actions[8]).toEqual({ id: 'more', label: '…', enabled: false, rect: row(8) })
  })
})

/** The ``uv`` of a texture point of the trade plate, the way three reports it. */
function tradeUv(x: number, y: number): { x: number; y: number } {
  return { x: x / 512, y: 1 - y / 512 }
}

/** The centre of a trade row. */
function rowCentre(index: number): { x: number; y: number } {
  return tradeUv(256, 160 + index * 36 + 16)
}

describe('pressedTrade, what a press on the trade plate asks for', () => {
  const empty = buildTrade(MATCH, EMPTY_TRADE_DRAFT, false)
  const chosen = buildTrade(MATCH, { ...EMPTY_TRADE_DRAFT, receiver: 'seat-1' }, false)

  it('resolves the receiver, a give row, both cash rows and closing', () => {
    expect(pressedTrade(empty, rowCentre(0))).toEqual({ kind: 'receiver' })
    expect(pressedTrade(empty, rowCentre(1))).toEqual({ kind: 'give', index: 1 })
    expect(pressedTrade(empty, rowCentre(2))).toEqual({ kind: 'cash', side: 'give' })
    expect(pressedTrade(empty, rowCentre(3))).toEqual({ kind: 'cash', side: 'want' })
    expect(pressedTrade(empty, rowCentre(5))).toEqual({ kind: 'close' })
  })

  it('resolves sending only once a receiver makes the trade sendable', () => {
    expect(pressedTrade(empty, rowCentre(4))).toBeNull()
    expect(pressedTrade(chosen, rowCentre(5))).toEqual({ kind: 'send' })
  })

  it('resolves a want row of the chosen receiver', () => {
    expect(pressedTrade(chosen, rowCentre(2))).toEqual({ kind: 'want', index: 5 })
  })

  it('resolves nothing over the lines or outside the plate', () => {
    expect(pressedTrade(empty, tradeUv(256, 100))).toBeNull()
    expect(pressedTrade(empty, tradeUv(600, 100))).toBeNull()
  })
})

describe('nextReceiver, the receiver row that cycles', () => {
  it('cycles through the candidates and back to no receiver', () => {
    expect(nextReceiver(null, ['seat-1', 'seat-2'])).toBe('seat-1')
    expect(nextReceiver('seat-1', ['seat-1', 'seat-2'])).toBe('seat-2')
    expect(nextReceiver('seat-2', ['seat-1', 'seat-2'])).toBeNull()
  })

  it('starts over at the first candidate when there are none or it is unknown', () => {
    expect(nextReceiver('seat-9', ['seat-1', 'seat-2'])).toBe('seat-1')
    expect(nextReceiver(null, [])).toBeNull()
  })
})

describe('applyTradePress, the draft after a press', () => {
  const chosen: MonopolyTradeDraft = { ...EMPTY_TRADE_DRAFT, receiver: 'seat-1' }

  it('clears the asked properties when the receiver changes', () => {
    const marked = { ...chosen, want: [5] }

    expect(applyTradePress(marked, ['seat-1', 'seat-2'], { kind: 'receiver' })).toEqual({
      ...marked,
      receiver: 'seat-2',
      want: [],
    })
  })

  it('toggles one property on each side', () => {
    expect(applyTradePress(chosen, ['seat-1'], { kind: 'give', index: 1 })).toEqual({
      ...chosen,
      give: [1],
    })
    expect(applyTradePress(chosen, ['seat-1'], { kind: 'want', index: 5 })).toEqual({
      ...chosen,
      want: [5],
    })
    const marked = { ...chosen, give: [1, 3] }
    expect(applyTradePress(marked, ['seat-1'], { kind: 'give', index: 1 })).toEqual({
      ...chosen,
      give: [3],
    })
  })

  it('leaves the draft alone for cash, send and close', () => {
    expect(applyTradePress(chosen, ['seat-1'], { kind: 'cash', side: 'give' })).toEqual(chosen)
    expect(applyTradePress(chosen, ['seat-1'], { kind: 'send' })).toEqual(chosen)
    expect(applyTradePress(chosen, ['seat-1'], { kind: 'close' })).toEqual(chosen)
  })
})

describe('tradeCandidates, who can receive a proposal', () => {
  it('offers every other seat still in the match, never the viewer', () => {
    const match = matchWith([
      player('seat-0'),
      player('seat-1'),
      player('seat-2', { eliminated: true }),
      player('seat-3'),
    ])

    expect(tradeCandidates(match.view)).toEqual(['seat-1', 'seat-3'])
  })
})
