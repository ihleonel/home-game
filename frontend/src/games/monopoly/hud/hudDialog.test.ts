// The modal the match waits for, translated from the plate models into HUD
// elements (T13 of monopoly-go-look.md). Runs in Node.

import { describe, expect, it } from 'vitest'
import type { MatchSeatRosterEntry } from '../../matchRoster'
import type { MatchState } from '../../registry'
import { EMPTY_TRADE_DRAFT } from '../trade'
import { buildHudDialog, dialogPress } from './hudDialog'
import type { HudScreen } from './hudSurface'
import type { MonopolyAction, MonopolyPlayer, MonopolyView } from '../view'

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
    phase: 'awaiting_roll',
    turn: 'seat-0',
    players: [
      player('seat-0', { properties: [1] }),
      player('seat-1', { properties: [5] }),
    ],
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

const propose: MonopolyAction = { name: 'propose', prompt: 'Proponé', options: [], freeform: true }
const bid: MonopolyAction = { name: 'bid', prompt: 'Pujá', options: ['121', '130'], freeform: false }
const pass: MonopolyAction = { name: 'pass', prompt: 'Pasá la subasta.', options: [], freeform: false }
const accept: MonopolyAction = {
  name: 'confirm_card',
  prompt: 'Aceptá la carta.',
  options: [],
  freeform: false,
}

const element = (screen: HudScreen | null, id: string) =>
  screen?.elements.find((entry) => entry.id === id)

const centreOf = (screen: HudScreen, id: string) => {
  const rect = element(screen, id)?.rect
  if (rect === undefined) throw new Error(`missing ${id}`)
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}

describe('buildHudDialog, the modal the match waits for', () => {
  it('builds the trade modal over a veil with its title lines and rows', () => {
    const screen = buildHudDialog({
      match: matchWith({ actions: [propose] }),
      trade: { ...EMPTY_TRADE_DRAFT, receiver: 'seat-1', give: [1], want: [5] },
      tradeOpen: true,
      busy: false,
    })

    expect(element(screen, 'hud:dialog-veil')?.kind).toBe('panel')
    expect(element(screen, 'hud:dialog')?.lines).toEqual(['Comercio'])
    expect(element(screen, 'trade:receiver')).toMatchObject({ kind: 'button', text: 'Receptor: Beto', enabled: true })
    expect(element(screen, 'trade:give:1')?.text).toBe('Entregar: Avenida Mediterráneo ✓')
    expect(element(screen, 'trade:want:5')?.text).toBe('Pedir: Ferrocarril Reading ✓')
    expect(element(screen, 'trade:send')).toMatchObject({ text: 'Proponer el trato', enabled: true })
    expect(element(screen, 'trade:close')?.text).toBe('Cerrar')
  })

  it('builds the auction modal with its bid ladder and pass', () => {
    const screen = buildHudDialog({
      match: matchWith({
        auction: { space: 3, high_bid: 120, high_bidder: 'seat-0', waiting_for: ['seat-1'] },
        actions: [bid, pass],
      }),
      trade: EMPTY_TRADE_DRAFT,
      tradeOpen: false,
      busy: false,
    })

    expect(element(screen, 'hud:dialog')?.lines?.[0]).toBe('Subasta')
    expect(element(screen, 'bid:121')?.text).toBe('Pujá: $121')
    expect(element(screen, 'pass')?.text).toBe('Pasá la subasta.')
  })

  it('prefers the drawn card over the auction and the trade form', () => {
    const screen = buildHudDialog({
      match: matchWith({
        pending: { kind: 'card', deck: 'chance', id: '13', title: 'Multa por exceso de velocidad: $15.' },
        actions: [accept, bid, pass],
        auction: { space: 3, high_bid: 0, high_bidder: null, waiting_for: [] },
      }),
      trade: EMPTY_TRADE_DRAFT,
      tradeOpen: true,
      busy: false,
    })

    expect(element(screen, 'confirm_card')?.text).toBe('Aceptá la carta.')
    expect(element(screen, 'hud:dialog')?.lines).toEqual([
      'Suerte',
      'Multa por exceso de velocidad: $15.',
    ])
    expect(element(screen, 'trade:close')).toBeUndefined()
    expect(element(screen, 'bid:121')).toBeUndefined()
  })

  it('has no modal when nothing is being asked', () => {
    expect(
      buildHudDialog({
        match: matchWith(),
        trade: EMPTY_TRADE_DRAFT,
        tradeOpen: false,
        busy: false,
      }),
    ).toBeNull()
  })

  it('greys the rows while busy', () => {
    const screen = buildHudDialog({
      match: matchWith(),
      trade: { ...EMPTY_TRADE_DRAFT, receiver: 'seat-1' },
      tradeOpen: true,
      busy: true,
    })

    expect(element(screen, 'trade:send')?.enabled).toBe(false)
    expect(element(screen, 'trade:close')?.enabled).toBe(true)
  })
})

describe('dialogPress, what a press on the modal asks for', () => {
  const screen = buildHudDialog({
    match: matchWith(),
    trade: { ...EMPTY_TRADE_DRAFT, receiver: 'seat-1' },
    tradeOpen: true,
    busy: false,
  })
  if (screen === null) throw new Error('expected the trade modal')

  it('answers the id of an enabled action row', () => {
    expect(dialogPress(screen, centreOf(screen, 'trade:close'))).toBe('trade:close')
    expect(dialogPress(screen, centreOf(screen, 'trade:receiver'))).toBe('trade:receiver')
  })

  it('answers nothing for the veil, the panel or bare screen', () => {
    expect(dialogPress(screen, { x: 10, y: 10 })).toBeNull()
    expect(dialogPress(screen, centreOf(screen, 'hud:dialog'))).toBeNull()
  })
})
