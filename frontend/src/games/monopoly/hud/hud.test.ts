// The game screen as pure HUD data: top bar, bubble, actions, tabs and the
// pointer resolver. Runs in Node, like the rest of the console model.

import { describe, expect, it } from 'vitest'
import type { MatchSeatRosterEntry } from '../../matchRoster'
import type { MatchState } from '../../registry'
import { PANES } from '../panes'
import { HUD_PALETTE } from './hudTokens'
import { HUD_SCREEN, hudFrame, hudPoint } from './hudSurface'
import { buildHud, commandOffered, pressedHud } from './hud'
import type { HudElement, HudScreen } from './hudSurface'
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
    players: [player('seat-0'), player('seat-1', { cash: 1200 })],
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

const offer = {
  id: '1',
  proposer: 'seat-1',
  receiver: 'seat-0',
  give: { properties: [], cash: 50 },
  want: { properties: [], cash: 0 },
  valid: true,
}

const screenOf = (
  match: MatchState<MonopolyView>,
  pane: 'tablero' | 'cartera' | 'mesa' = 'tablero',
  busy = false,
): HudScreen => buildHud({ match, pane, busy })

const element = (screen: HudScreen, id: string): HudElement | undefined =>
  screen.elements.find((entry) => entry.id === id)

describe('buildHud, the game screen', () => {
  it('shrinks the controls on a short frame so the board stays in sight', () => {
    const full = buildHud({ match: matchWith(), pane: 'tablero', busy: false })
    const compact = buildHud({
      match: matchWith(),
      pane: 'tablero',
      busy: false,
      frame: { width: 1080, height: 900 },
    })
    const fullRoll = element(full, 'noop')?.rect ?? { height: 0, y: 0 }
    const compactRoll = element(compact, 'noop')?.rect ?? { height: 0, y: 0 }
    const compactTabs = element(compact, 'hud:tabs')?.rect ?? { height: 0, y: 0 }

    expect(compactRoll.height).toBeLessThan(fullRoll.height)
    expect(compactTabs.y + compactTabs.height).toBeLessThanOrEqual(900)
    // The free band the board shows through is at least half the frame.
    const compactBubble = element(compact, 'hud:turn')?.rect ?? { height: 0, y: 0 }
    expect(compactRoll.y - (compactBubble.y + compactBubble.height)).toBeGreaterThan(300)
  })

  it('hangs the seat chip, the cash bar and the turn bubble on the screen', () => {
    const screen = screenOf(matchWith())

    expect(element(screen, 'hud:top')?.kind).toBe('panel')
    expect(element(screen, 'hud:seat')).toMatchObject({ text: 'A', label: 'Ana', circle: true })
    expect(element(screen, 'hud:cash')).toMatchObject({
      text: '$1.500',
      icon: 'coin',
      kind: 'bar',
    })
    expect(element(screen, 'hud:turn')?.text).toBe('¡Tu turno! · Tirá los dados')
  })

  it('names the seat whose turn it is and leaves the spectator without a cash bar', () => {
    const other = screenOf(matchWith({ turn: 'seat-1' }))
    expect(element(other, 'hud:turn')?.text).toBe('Turno de Beto')

    const spectator = screenOf(matchWith({ you: undefined }))
    expect(element(spectator, 'hud:cash')).toBeUndefined()
    expect(element(spectator, 'hud:seat')?.label).toBe('Espectador')
  })

  it('prints the roll as the primary button and the other offered actions beside it', () => {
    const actions: MonopolyAction[] = [
      { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
      { name: 'pay_income_tax', prompt: 'Elegí impuesto', options: ['percent'], freeform: false },
      { name: 'build', prompt: 'Construí', options: ['1'], freeform: false },
    ]
    const screen = screenOf(matchWith({ actions }))

    expect(element(screen, 'roll')).toMatchObject({
      kind: 'button',
      text: 'Tirá los dados',
      icon: 'dice',
      fill: HUD_PALETTE.gold,
      enabled: true,
    })
    expect(element(screen, 'pay_income_tax:percent')).toMatchObject({
      text: 'Elegí impuesto: percent',
      enabled: true,
    })
    expect(element(screen, 'build:1')?.text).toBe('Construí en Avenida Mediterráneo · $50')
  })

  it('keeps the dice button for rolling and shows a purchase as its own button', () => {
    const buy: MonopolyAction = { name: 'buy', prompt: 'Comprá', options: [], freeform: false }
    const waiting = screenOf(matchWith({ actions: [buy] }))
    const dice = element(waiting, 'noop')
    const purchase = element(waiting, 'buy')

    expect(dice).toMatchObject({ text: 'Elegí una acción', enabled: false, circle: true })
    expect(purchase).toMatchObject({ kind: 'button', text: 'Comprá', enabled: true })
    expect(purchase?.circle).toBeUndefined()

    const withRoll = screenOf(matchWith({
      actions: [{ name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false }, buy],
    }))
    expect(element(withRoll, 'roll')).toMatchObject({ circle: true, text: 'Tirá los dados' })
    expect(element(withRoll, 'buy')).toMatchObject({ kind: 'button', text: 'Comprá', enabled: true })
  })

  it('stands Rechazar on the left and Comprar on the right when the server offers both', () => {
    const buy: MonopolyAction = { name: 'buy', prompt: 'Comprá Avenida Báltica por $60.', options: [], freeform: false }
    const decline: MonopolyAction = { name: 'decline', prompt: 'No la compres.', options: [], freeform: false }
    for (const actions of [[buy, decline], [decline, buy]]) {
      const screen = screenOf(matchWith({ actions }))
      const left = element(screen, 'decline')
      const right = element(screen, 'buy')
      if (left === undefined || right === undefined) throw new Error('missing purchase buttons')

      expect(left.rect.x).toBeLessThan(right.rect.x)
      expect(left.rect.y).toBe(right.rect.y)
      expect(left.fill).toBe(HUD_PALETTE.green)
      expect(right.fill).toBe(HUD_PALETTE.blue)
    }
  })

  it('always surfaces the valueless actions like Terminá tu turno beside the property ones', () => {
    const actions: MonopolyAction[] = [
      { name: 'build', prompt: 'Construí', options: ['18'], freeform: false },
      { name: 'sell', prompt: 'Vendé', options: ['18'], freeform: false },
      { name: 'mortgage', prompt: 'Hipotecá', options: ['8', '18'], freeform: false },
      { name: 'end_turn', prompt: 'Terminá tu turno.', options: [], freeform: false },
    ]
    const screen = screenOf(matchWith({ actions }))
    const endTurn = element(screen, 'end_turn')
    const first = element(screen, 'build:18')
    if (endTurn === undefined || first === undefined) throw new Error('missing progress buttons')

    expect(endTurn).toMatchObject({ kind: 'button', text: 'Terminá tu turno.', enabled: true })
    expect(endTurn.rect.x).toBeGreaterThan(first.rect.x)
    expect(element(screen, 'mortgage:18')).toBeUndefined()

    const cash: MonopolyAction[] = [
      { name: 'sell', prompt: 'Vendé', options: ['18'], freeform: false },
      { name: 'mortgage', prompt: 'Hipotecá', options: ['8'], freeform: false },
      { name: 'pay_debt', prompt: 'Pagá la deuda.', options: [], freeform: false },
      { name: 'declare_bankruptcy', prompt: 'Declarate en bancarrota.', options: [], freeform: false },
    ]
    const raising = screenOf(matchWith({ actions: cash }))
    expect(element(raising, 'pay_debt')).toBeDefined()
    expect(element(raising, 'declare_bankruptcy')).toBeDefined()
  })

  it('disables the primary button while nothing can be rolled', () => {
    const primary = element(screenOf(matchWith()), 'noop')
    const waiting = element(screenOf(matchWith({ turn: 'seat-1' })), 'noop')

    expect(primary).toMatchObject({ text: 'Elegí una acción', enabled: false })
    expect(waiting).toMatchObject({ text: 'Esperá tu turno', enabled: false })
  })

  it('puts the three tabs at the bottom in the panel order, the open one active', () => {
    const screen = screenOf(matchWith(), 'cartera')
    const tabs = PANES.map(({ key }) => element(screen, `tab:${key}`))

    expect(tabs.map((tab) => tab?.text)).toEqual(PANES.map(({ label }) => label))
    expect(tabs.map((tab) => tab?.active)).toEqual([false, true, false])
    for (const tab of tabs) expect(tab?.enabled).toBe(true)
  })

  it('hangs a badge with the waiting offers on the table tab and the actions on the wallet tab', () => {
    const actions: MonopolyAction[] = [
      { name: 'build', prompt: 'Construí', options: ['1'], freeform: false },
    ]
    const screen = screenOf(matchWith({ offers: [offer, { ...offer, id: '2' }], actions }))

    expect(element(screen, 'tab-badge:mesa')).toMatchObject({ text: '2', kind: 'badge' })
    expect(element(screen, 'tab-badge:cartera')).toMatchObject({ text: '1', kind: 'badge' })
  })

  it('flanks the circular primary with the secondary actions and hangs an x1 badge', () => {
    const actions: MonopolyAction[] = [
      { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
      { name: 'build', prompt: 'Construí', options: ['1'], freeform: false },
      { name: 'sell', prompt: 'Vendé', options: ['1'], freeform: false },
    ]
    const screen = screenOf(matchWith({ actions }))
    const primary = element(screen, 'roll')

    expect(primary?.circle).toBe(true)
    expect(primary?.rect.width).toBe(primary?.rect.height)
    expect(element(screen, 'hud:roll-badge')).toMatchObject({ text: 'x1', circle: true })
    expect(element(screen, 'build:1')?.fill).toBe(HUD_PALETTE.green)
    expect(element(screen, 'sell:1')?.fill).toBe(HUD_PALETTE.blue)
  })

  it('puts the wallet and table shortcuts in the top bar', () => {
    const screen = screenOf(matchWith())
    const centre = (id: string) => {
      const rect = element(screen, id)?.rect
      if (rect === undefined) throw new Error(`missing ${id}`)
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
    }

    expect(element(screen, 'hud:open-cartera')?.icon).toBe('wallet')
    expect(element(screen, 'hud:open-mesa')?.icon).toBe('table')
    expect(pressedHud(screen, centre('hud:open-cartera'))).toEqual({ kind: 'pane', pane: 'cartera' })
    expect(pressedHud(screen, centre('hud:open-mesa'))).toEqual({ kind: 'pane', pane: 'mesa' })
  })

  it('cuts the secondary actions at two with an ellipsis entry', () => {
    const actions: MonopolyAction[] = [
      { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
      { name: 'pay_income_tax', prompt: 'Elegí impuesto', options: ['a', 'b', 'c', 'd'], freeform: false },
    ]
    const screen = screenOf(matchWith({ actions }))
    const secondary = screen.elements.filter(
      (entry) => entry.id.startsWith('pay_income_tax:') || entry.id === 'hud:more',
    )

    expect(secondary).toHaveLength(2)
    expect(secondary[1]).toMatchObject({ id: 'hud:more', text: '…', enabled: false })
  })

  it('greys the action buttons while busy but keeps the tabs pressable', () => {
    const actions: MonopolyAction[] = [
      { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
      { name: 'build', prompt: 'Construí', options: ['1'], freeform: false },
    ]
    const screen = screenOf(matchWith({ actions }), 'tablero', true)

    expect(element(screen, 'roll')?.enabled).toBe(false)
    expect(element(screen, 'build:1')?.enabled).toBe(false)
    expect(element(screen, 'tab:tablero')?.enabled).toBe(true)
  })

  it('floats a cash popup that rises with the animation progress', () => {
    const low = buildHud({
      match: matchWith(),
      pane: 'tablero',
      busy: false,
      popup: { text: '+$200', rise: 0 },
    })
    const high = buildHud({
      match: matchWith(),
      pane: 'tablero',
      busy: false,
      popup: { text: '+$200', rise: 1 },
    })

    expect(element(low, 'hud:popup')?.text).toBe('+$200')
    expect((element(high, 'hud:popup')?.rect.y ?? 0)).toBeLessThan(
      element(low, 'hud:popup')?.rect.y ?? 0,
    )
  })

  it('paints the bubble and the primary button with the dark body ink', () => {
    const actions: MonopolyAction[] = [
      { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
    ]
    const screen = screenOf(matchWith({ actions }))

    expect(element(screen, 'hud:turn')?.role).toBe('title')
    expect(element(screen, 'roll')?.role).toBe('title')
  })

  it('offers Comercio under the bubble while a trade can be proposed and none is open', () => {
    const propose: MonopolyAction = { name: 'propose', prompt: 'Proponé', options: [], freeform: true }
    const screen = screenOf(matchWith({ actions: [propose] }))
    const button = element(screen, 'trade:open')
    const rect = button?.rect
    if (rect === undefined) throw new Error('missing trade:open')

    expect(button).toMatchObject({ kind: 'button', text: 'Comercio', icon: 'cards' })
    expect(pressedHud(screen, { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 })).toEqual({
      kind: 'command',
      name: 'trade',
      value: 'open',
    })
    const open = buildHud({
      match: matchWith({ actions: [propose] }),
      pane: 'tablero',
      busy: false,
      tradeOpen: true,
    })
    expect(element(open, 'trade:open')).toBeUndefined()
  })

  it('lists open offers on the table overlay with the responses the server offers', () => {
    const responses: MonopolyAction[] = [
      { name: 'accept', prompt: 'Aceptá', options: ['1'], freeform: false },
      { name: 'reject', prompt: 'Rechazá', options: ['1'], freeform: false },
    ]
    const screen = screenOf(matchWith({ offers: [offer], actions: responses }), 'mesa')
    const accept = element(screen, 'accept:1')
    const rect = accept?.rect
    if (rect === undefined) throw new Error('missing accept:1')

    expect(accept).toMatchObject({ kind: 'button', text: 'Aceptar' })
    expect(element(screen, 'reject:1')).toMatchObject({ text: 'Rechazar' })
    expect(pressedHud(screen, { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 })).toEqual({
      kind: 'command',
      name: 'accept',
      value: '1',
    })

    const stale = screenOf(matchWith({ offers: [{ ...offer, valid: false }], actions: responses }), 'mesa')
    expect(element(stale, 'accept:1')).toBeUndefined()
    expect(element(stale, 'reject:1')).toBeDefined()

    const withdrawResponse: MonopolyAction[] = [
      { name: 'withdraw', prompt: 'Retirá', options: ['1'], freeform: false },
    ]
    const proposer = screenOf(
      matchWith({
        offers: [{ ...offer, proposer: 'seat-0', receiver: 'seat-1' }],
        actions: withdrawResponse,
      }),
      'mesa',
    )
    expect(element(proposer, 'withdraw:1')).toMatchObject({ text: 'Retirar' })
  })

  it('prints the tapped space card on the board tab, capped like the console', () => {
    const screen = buildHud({ match: matchWith(), pane: 'tablero', busy: false, selected: 1 })
    const card = element(screen, 'hud:detail')

    expect(card?.kind).toBe('panel')
    expect(card?.lines?.[0]).toBe('Avenida Mediterráneo')
    expect(card?.lines).toContain('Precio: $60')
    expect(card?.lines).toHaveLength(6)
    expect(card?.lines?.[5]).toBe('…')
    expect(
      element(buildHud({ match: matchWith(), pane: 'tablero', busy: false }), 'hud:detail'),
    ).toBeUndefined()
    expect(
      element(
        buildHud({ match: matchWith(), pane: 'cartera', busy: false, selected: 1 }),
        'hud:detail',
      ),
    ).toBeUndefined()
  })

  it('announces the winner instead of the turn bubble when the match is finished', () => {
    const own = screenOf(matchWith({ finished: true, winner: 'seat-0' }))
    expect(element(own, 'hud:winner')?.text).toBe('Has ganado la partida.')
    expect(element(own, 'hud:turn')).toBeUndefined()

    const other = screenOf(matchWith({ finished: true, winner: 'seat-1' }))
    expect(element(other, 'hud:winner')?.text).toBe('Ha ganado Beto.')

    const abandoned = screenOf(
      matchWith({ finished: true, winner: 'seat-0', ended_by_abandon: true }),
    )
    expect(element(abandoned, 'hud:winner')).toBeUndefined()
    expect(element(abandoned, 'hud:turn')).toBeDefined()
  })

  it('prints the open section overlay from the console model and steps the board HUD aside', () => {
    const actions: MonopolyAction[] = [
      { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
    ]
    const cartera = screenOf(matchWith({ actions }), 'cartera')
    const overlay = element(cartera, 'hud:pane')

    expect(overlay?.lines?.[0]).toBe('Tu situación')
    expect(overlay?.lines).toContain('Capital: $1.500')
    expect(overlay?.rect.y).toBe(180)
    expect(element(cartera, 'hud:turn')).toBeUndefined()
    expect(element(cartera, 'roll')).toBeUndefined()
    expect(element(cartera, 'noop')).toBeUndefined()
    expect(element(screenOf(matchWith(), 'tablero'), 'hud:pane')).toBeUndefined()
  })
})

describe('pressedHud, what a press on the HUD does', () => {
  const actions: MonopolyAction[] = [
    { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
    { name: 'pay_income_tax', prompt: 'Elegí impuesto', options: ['percent'], freeform: false },
  ]
  const screen = screenOf(matchWith({ actions }), 'tablero')
  const centreOf = (id: string) => {
    const rect = element(screen, id)?.rect
    if (rect === undefined) throw new Error(`missing ${id}`)
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  }

  it('opens the view of the pressed tab', () => {
    expect(pressedHud(screen, centreOf('tab:mesa'))).toEqual({ kind: 'pane', pane: 'mesa' })
  })

  it('submits an action command, splitting the option after the first colon', () => {
    expect(pressedHud(screen, centreOf('pay_income_tax:percent'))).toEqual({
      kind: 'command',
      name: 'pay_income_tax',
      value: 'percent',
    })
    expect(pressedHud(screen, centreOf('roll'))).toEqual({
      kind: 'command',
      name: 'roll',
      value: null,
    })
  })

  it('answers nothing for bare decorative pieces', () => {
    expect(pressedHud(screen, centreOf('hud:turn'))).toBeNull()
    expect(pressedHud(screen, { x: 5, y: 5 })).toBeNull()
  })
})

describe('the HUD frame follows the canvas aspect', () => {
  it('keeps the portrait reference and widens or narrows with the screen', () => {
    expect(HUD_SCREEN).toEqual({ width: 1080, height: 1920 })
    expect(hudFrame(9 / 16)).toEqual({ width: 1080, height: 1920 })
    expect(hudFrame(9 / 19.5)).toEqual({ width: 1080, height: 2340 })
    expect(hudFrame(16 / 9)).toEqual({ width: 1080, height: 900 })
  })

  it('maps a pointer of the drawn canvas into the same frame the model laid out', () => {
    const frame = hudFrame(540 / 960)
    expect(hudPoint({ x: 270, y: 480 }, { width: 540, height: 960 })).toEqual({
      x: frame.width / 2,
      y: frame.height / 2,
    })
  })
})

describe('commandOffered, the guard before submitting an action', () => {
  it('accepts only the actions and options the current view offers', () => {
    const view = matchWith({
      actions: [
        { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
        { name: 'pay_income_tax', prompt: 'Elegí impuesto', options: ['percent'], freeform: false },
      ],
    }).view

    expect(commandOffered(view, 'roll', null)).toBe(true)
    expect(commandOffered(view, 'pay_income_tax', 'percent')).toBe(true)
    expect(commandOffered(view, 'pay_income_tax', 'flat')).toBe(false)
    expect(commandOffered(view, 'pay_income_tax', null)).toBe(false)
    expect(commandOffered(view, 'roll', 'x')).toBe(false)
    expect(commandOffered(view, 'buy', null)).toBe(false)
  })
})
