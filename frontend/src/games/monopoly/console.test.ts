// The console's first plate: whose turn it is. It reads the same ``MonopolyView``
// the board already draws, which is what lets the status strip leave the DOM
// without the match state changing hands.

import { describe, expect, it } from 'vitest'
import type { MatchSeatRosterEntry } from '../matchRoster'
import type { MatchState } from '../registry'
import { buildConsole } from './console'
import type { MonopolyPane } from './panes'
import { actionAt, surfaceAt } from './surface'
import type { MonopolyPlayer, MonopolyView } from './view'

const roster: MatchSeatRosterEntry[] = [
  {
    seat_id: 'seat-0',
    index: 0,
    display_name: 'Ana',
    game_marker: 'sombrero',
    game_marker_label: 'Sombrero',
  },
  {
    seat_id: 'seat-1',
    index: 1,
    display_name: 'Beto',
    game_marker: 'perro',
    game_marker_label: 'Perro',
  },
]

function player(seat: string): MonopolyPlayer {
  return {
    seat,
    cash: 1500,
    position: 0,
    properties: [],
    in_jail: false,
    jail_turns: 0,
    jail_cards: 0,
    eliminated: false,
  }
}

function matchWith(
  turn: string | null,
  overrides: Partial<MonopolyView> = {},
): MatchState<MonopolyView> {
  const view: MonopolyView = {
    finished: false,
    winner: null,
    phase: 'awaiting_roll',
    turn,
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

/** The console for a match, with the tap, the open view and busy the tests vary. */
function consoleOf(
  match: MatchState<MonopolyView>,
  selected: number | null = null,
  pane: MonopolyPane = 'tablero',
  busy = false,
  tradeOpen = false,
): ReturnType<typeof buildConsole> {
  return buildConsole(match, selected, pane, busy, tradeOpen)
}

/** The printed rent schedule of Avenida Mediterráneo, in the deed's order. */
const MEDITERRANEAN_RENTS = [
  { text: 'Renta base: $2', role: 'body' },
  { text: 'Con grupo completo: $4', role: 'body' },
  { text: '1 casa: $10', role: 'body' },
  { text: '2 casas: $30', role: 'body' },
  { text: '3 casas: $90', role: 'body' },
  { text: '4 casas: $160', role: 'body' },
  { text: 'Hotel: $250', role: 'body' },
]

describe('buildConsole, the tapped space', () => {
  it('draws no detail plate while nothing is tapped', () => {
    const model = consoleOf(matchWith('seat-0'), null)

    expect(model.surfaces.map((surface) => surface.id)).toEqual(['readout', 'tabs'])
  })

  it('draws the tapped street with its printed deed and its owner', () => {
    const model = consoleOf(matchWith('seat-0'), 1)

    expect(model.surfaces.map((surface) => surface.id)).toEqual(['readout', 'detail', 'tabs'])
    expect(model.surfaces[1].lines).toEqual([
      { text: 'Avenida Mediterráneo', role: 'title' },
      { text: 'Calle', role: 'label' },
      { text: 'Marrón', role: 'label' },
      { text: 'Precio: $60', role: 'value' },
      ...MEDITERRANEAN_RENTS,
      { text: 'Dueño: Sin dueño', role: 'body' },
    ])
  })

  it('prints the buildings standing on the tapped street and who owns it', () => {
    const model = consoleOf(
      matchWith('seat-0', { buildings: { '1': 2 }, owners: { '1': 'seat-0' } }),
      1,
    )

    expect(model.surfaces[1].lines).toContainEqual({ text: 'Edificios: 2 casas', role: 'body' })
    expect(model.surfaces[1].lines).toContainEqual({ text: 'Dueño: Ana', role: 'body' })
  })

  it('prints the mortgage and the cost of lifting it on a mortgaged street', () => {
    const model = consoleOf(matchWith('seat-0', { mortgaged: { '1': true } }), 1)

    expect(model.surfaces[1].lines).toContainEqual({
      text: 'Hipotecada · Valor $30 · Levantar $33',
      role: 'value',
    })
  })

  it('prints no rent schedule for a space that has no title deed', () => {
    const model = consoleOf(matchWith('seat-0'), 5)

    const texts = model.surfaces[1].lines.map((line) => line.text)
    expect(texts).toEqual([
      'Ferrocarril Reading',
      'Ferrocarril',
      'Precio: $200',
      'Dueño: Sin dueño',
    ])
  })

  it('draws a space nobody can buy without a price line', () => {
    const model = consoleOf(matchWith('seat-0'), 0)

    expect(model.surfaces[1].lines).toEqual([
      { text: 'Salida', role: 'title' },
    ])
  })
})

describe('buildConsole, the turn readout', () => {
  it('prints the name of the seat that has the turn', () => {
    const model = consoleOf(matchWith('seat-1'))

    expect(model.surfaces).toHaveLength(2)
    expect(model.surfaces[0].id).toBe('readout')
    expect(model.surfaces[0].lines).toEqual([{ text: 'Turno de Beto', role: 'title' }])
    expect(model.surfaces[0].actions).toEqual([])
  })

  it('prints that nobody has the turn when the view says so', () => {
    const model = consoleOf(matchWith(null))

    expect(model.surfaces[0].lines).toEqual([{ text: 'Sin turno', role: 'title' }])
  })

  it('prints the last throw right below the turn', () => {
    const model = consoleOf(matchWith('seat-0', { last_roll: [3, 5] }))

    expect(model.surfaces[0].lines).toEqual([
      { text: 'Turno de Ana', role: 'title' },
      { text: 'Última tirada: 3 y 5', role: 'body' },
    ])
  })

  it('leaves no line behind when nothing has been thrown yet', () => {
    const model = consoleOf(matchWith('seat-0'))

    expect(model.surfaces[0].lines).toEqual([{ text: 'Turno de Ana', role: 'title' }])
  })

  it('prints the card the throw drew, after the throw', () => {
    const model = consoleOf(
      matchWith('seat-0', {
        last_roll: [2, 4],
        last_card: { deck: 'chance', id: 'go', title: 'Avanza al GO' },
      }),
    )

    expect(model.surfaces[0].lines).toEqual([
      { text: 'Turno de Ana', role: 'title' },
      { text: 'Última tirada: 2 y 4', role: 'body' },
      { text: 'Suerte: Avanza al GO', role: 'body' },
    ])
  })

  it('prints no card line when the last throw drew none', () => {
    const model = consoleOf(matchWith('seat-0', { last_roll: [2, 4] }))

    expect(model.surfaces[0].lines).toEqual([
      { text: 'Turno de Ana', role: 'title' },
      { text: 'Última tirada: 2 y 4', role: 'body' },
    ])
  })

  it('prints the space the open auction is running on, after the card', () => {
    const model = consoleOf(
      matchWith('seat-0', {
        last_card: { deck: 'chance', id: 'go', title: 'Avanza al GO' },
        auction: { space: 1, high_bid: 120, high_bidder: null, waiting_for: [] },
      }),
    )

    expect(model.surfaces[0].lines).toEqual([
      { text: 'Turno de Ana', role: 'title' },
      { text: 'Suerte: Avanza al GO', role: 'body' },
      { text: 'Subasta de Avenida Mediterráneo', role: 'body' },
    ])
  })

  it('prints no auction line when nothing is being auctioned', () => {
    const model = consoleOf(matchWith('seat-0', { last_roll: [1, 1] }))

    expect(model.surfaces[0].lines).toEqual([
      { text: 'Turno de Ana', role: 'title' },
      { text: 'Última tirada: 1 y 1', role: 'body' },
    ])
  })

  it('places the readout where the hit test can reach it', () => {
    const model = consoleOf(matchWith('seat-0'))
    const [readout] = model.surfaces
    const centre = {
      x: readout.rect.x + readout.rect.width / 2,
      y: readout.rect.y + readout.rect.height / 2,
    }

    expect(surfaceAt(model, centre)).toBe(readout)
  })
})

describe('buildConsole, the printed tabs', () => {
  it('prints the three views in strip order on the top band', () => {
    const model = consoleOf(matchWith('seat-0'))
    const tabs = model.surfaces.find((surface) => surface.id === 'tabs')

    expect(tabs).toEqual({
      id: 'tabs',
      rect: { x: 0, y: 0, width: 1024, height: 64 },
      lines: [],
      actions: [
        {
          id: 'tablero',
          label: 'Tablero',
          enabled: false,
          rect: { x: 0, y: 0, width: 1024 / 3, height: 64 },
        },
        {
          id: 'cartera',
          label: 'Cartera',
          enabled: true,
          rect: { x: 1024 / 3, y: 0, width: 1024 / 3, height: 64 },
        },
        {
          id: 'mesa',
          label: 'Mesa',
          enabled: true,
          rect: { x: 2048 / 3, y: 0, width: 1024 / 3, height: 64 },
        },
      ],
    })
  })

  it('marks the open view as not pressable and the other two as pressable', () => {
    const model = consoleOf(matchWith('seat-0'), null, 'cartera')
    const tabs = model.surfaces.find((surface) => surface.id === 'tabs')

    expect(tabs?.actions.map((action) => [action.id, action.enabled])).toEqual([
      ['tablero', true],
      ['cartera', false],
      ['mesa', true],
    ])
  })

  it('lets the hit test reach every tab inside its own third of the band', () => {
    const model = consoleOf(matchWith('seat-0'), null, 'mesa')
    const third = 1024 / 3

    for (const [index, id] of ['tablero', 'cartera', 'mesa'].entries()) {
      const hit = actionAt(model, { x: index * third + third / 2, y: 32 })
      expect(hit?.surface.id).toBe('tabs')
      expect(hit?.action.id).toBe(id)
    }
    expect(actionAt(model, { x: 512, y: 400 })).toBeNull()
  })
})

describe('buildConsole, the wallet plate', () => {
  it('prints the seat situation in the cartera rect when that view is open', () => {
    const model = consoleOf(matchWith('seat-0'), null, 'cartera')
    const plate = model.surfaces.find((surface) => surface.id === 'pane')

    expect(model.surfaces.map((surface) => surface.id)).toEqual(['readout', 'pane', 'tabs'])
    expect(plate).toEqual({
      id: 'pane',
      rect: { x: 320, y: 64, width: 320, height: 288 },
      lines: [
        { text: 'Tu situación', role: 'title' },
        { text: 'Capital: $1.500', role: 'body' },
        { text: 'Tus propiedades', role: 'label' },
        { text: 'Todavía no tenés propiedades.', role: 'body' },
      ],
      actions: [],
    })
  })

  it('prints the spectator line when the viewer has no seat', () => {
    const model = consoleOf(matchWith('seat-0', { you: undefined }), null, 'cartera')
    const plate = model.surfaces.find((surface) => surface.id === 'pane')

    expect(plate?.lines).toEqual([
      { text: 'Tu situación', role: 'title' },
      { text: 'Estás como espectador.', role: 'body' },
    ])
  })

  it('prints the jail sentence in the singular and the plural', () => {
    const jailed = (turns: number) =>
      matchWith('seat-0', {
        players: [{ ...player('seat-0'), in_jail: true, jail_turns: turns }, player('seat-1')],
      })
    const jailLine = (turns: number) =>
      consoleOf(jailed(turns), null, 'cartera')
        .surfaces.find((surface) => surface.id === 'pane')
        ?.lines.find((line) => line.text.startsWith('En la cárcel'))

    expect(jailLine(1)).toEqual({ text: 'En la cárcel (1 turno)', role: 'body' })
    expect(jailLine(2)).toEqual({ text: 'En la cárcel (2 turnos)', role: 'body' })
  })

  it('prints the jail cards only while the seat holds any', () => {
    const cards = (held: number) =>
      matchWith('seat-0', {
        players: [{ ...player('seat-0'), jail_cards: held }, player('seat-1')],
      })
    const cardLine = (held: number) =>
      consoleOf(cards(held), null, 'cartera')
        .surfaces.find((surface) => surface.id === 'pane')
        ?.lines.find((line) => line.text.startsWith('Cartas'))

    expect(cardLine(1)).toEqual({
      text: 'Cartas de «Salí de la cárcel gratis»: 1',
      role: 'body',
    })
    expect(cardLine(0)).toBeUndefined()
  })

  it('prints one line per property in board order, with its buildings and mortgage', () => {
    const model = consoleOf(
      matchWith('seat-0', {
        players: [{ ...player('seat-0'), properties: [3, 1] }, player('seat-1')],
        buildings: { '1': 2 },
        mortgaged: { '3': true },
      }),
      null,
      'cartera',
    )
    const plate = model.surfaces.find((surface) => surface.id === 'pane')

    expect(plate?.lines).toEqual([
      { text: 'Tu situación', role: 'title' },
      { text: 'Capital: $1.500', role: 'body' },
      { text: 'Tus propiedades', role: 'label' },
      { text: 'Avenida Mediterráneo · 2 casas', role: 'body' },
      { text: 'Avenida Báltica · Hipotecada', role: 'body' },
    ])
  })

  it('truncates with an ellipsis when the content does not fit the plate', () => {
    const model = consoleOf(
      matchWith('seat-0', {
        players: [{ ...player('seat-0'), properties: [1, 3, 5, 6, 8, 9, 11] }, player('seat-1')],
      }),
      null,
      'cartera',
    )
    const plate = model.surfaces.find((surface) => surface.id === 'pane')

    expect(plate?.lines).toEqual([
      { text: 'Tu situación', role: 'title' },
      { text: 'Capital: $1.500', role: 'body' },
      { text: 'Tus propiedades', role: 'label' },
      { text: 'Avenida Mediterráneo', role: 'body' },
      { text: 'Avenida Báltica', role: 'body' },
      { text: 'Ferrocarril Reading', role: 'body' },
      { text: '…', role: 'body' },
    ])
  })
})

describe('buildConsole, the table plate', () => {
  const offer = {
    id: '1',
    proposer: 'seat-0',
    receiver: 'seat-1',
    give: { properties: [1], cash: 100 },
    want: { properties: [5], cash: 0 },
    valid: true,
  }

  const plateOf = (match: MatchState<MonopolyView>) =>
    consoleOf(match, null, 'mesa').surfaces.find((surface) => surface.id === 'pane')

  it('prints the roster in the mesa rect when that view is open', () => {
    const model = consoleOf(
      matchWith('seat-0', {
        players: [
          { ...player('seat-0'), position: 1 },
          { ...player('seat-1'), cash: 1200, in_jail: true, jail_turns: 2 },
        ],
      }),
      null,
      'mesa',
    )
    const plate = model.surfaces.find((surface) => surface.id === 'pane')

    expect(model.surfaces.map((surface) => surface.id)).toEqual(['readout', 'pane', 'tabs'])
    expect(plate).toEqual({
      id: 'pane',
      rect: { x: 0, y: 64, width: 320, height: 288 },
      lines: [
        { text: 'Mesa', role: 'title' },
        { text: 'Ana (tú) · $1.500 · Avenida Mediterráneo', role: 'body' },
        { text: 'Beto · $1.200 · Salida · En la cárcel', role: 'body' },
      ],
      actions: [],
    })
  })

  it('marks a seat that is out of the game', () => {
    const plate = plateOf(
      matchWith('seat-0', {
        players: [player('seat-0'), { ...player('seat-1'), eliminated: true }],
      }),
    )

    expect(plate?.lines).toContainEqual({
      text: 'Beto · $1.500 · Salida · Fuera de la partida',
      role: 'body',
    })
  })

  it('names the departure space Salida for a seat standing on it, never GO', () => {
    const plate = plateOf(matchWith('seat-0'))

    expect(plate?.lines).toContainEqual({ text: 'Ana (tú) · $1.500 · Salida', role: 'body' })
    expect(plate?.lines.some((line) => line.text.includes(' GO'))).toBe(false)
  })

  it('prints the bank houses and hotels only while a bank is open', () => {
    const withBank = plateOf(matchWith('seat-0', { bank: { houses: 4, hotels: 1 } }))
    const without = plateOf(matchWith('seat-0'))

    expect(withBank?.lines).toContainEqual({ text: 'Casas: 4 · Hoteles: 1', role: 'body' })
    expect(without?.lines.some((line) => line.text.startsWith('Casas'))).toBe(false)
  })

  it('prints the open auction with its space, bid, bidder and who is waited on', () => {
    const plate = plateOf(
      matchWith('seat-0', {
        auction: { space: 3, high_bid: 120, high_bidder: 'seat-0', waiting_for: ['seat-1'] },
      }),
    )

    expect(plate?.lines.slice(3)).toEqual([
      { text: 'Subasta de Avenida Báltica', role: 'body' },
      { text: 'Puja más alta: $120', role: 'body' },
      { text: 'Mayor postor: Ana (tú)', role: 'body' },
      { text: 'Esperando la puja de Beto.', role: 'body' },
    ])
  })

  it('prints an auction with no bids yet and nobody left to bid', () => {
    const plate = plateOf(
      matchWith('seat-0', {
        auction: { space: 1, high_bid: 0, high_bidder: null, waiting_for: [] },
      }),
    )

    expect(plate?.lines).toContainEqual({
      text: 'Puja más alta: Todavía no hay pujas.',
      role: 'body',
    })
    expect(plate?.lines).toContainEqual({ text: 'No queda nadie por pujar.', role: 'body' })
    expect(plate?.lines.some((line) => line.text.startsWith('Mayor postor'))).toBe(false)
  })

  it('prints an open offer as its two sides and marks a stale one', () => {
    const plate = plateOf(matchWith('seat-0', { offers: [{ ...offer, valid: false }] }))

    expect(plate?.lines).toEqual([
      { text: 'Mesa', role: 'title' },
      { text: 'Ana (tú) · $1.500 · Salida', role: 'body' },
      { text: 'Beto · $1.500 · Salida', role: 'body' },
      { text: 'Ana entrega Avenida Mediterráneo y $100.', role: 'body' },
      { text: 'Ana pide Ferrocarril Reading y $0.', role: 'body' },
      { text: 'Ya no es aceptable.', role: 'body' },
    ])
  })

  it('truncates the table plate with an ellipsis past the line cap', () => {
    const plate = plateOf(
      matchWith('seat-0', {
        bank: { houses: 4, hotels: 1 },
        auction: { space: 3, high_bid: 120, high_bidder: 'seat-0', waiting_for: ['seat-1'] },
      }),
    )

    expect(plate?.lines).toEqual([
      { text: 'Mesa', role: 'title' },
      { text: 'Ana (tú) · $1.500 · Salida', role: 'body' },
      { text: 'Beto · $1.500 · Salida', role: 'body' },
      { text: 'Casas: 4 · Hoteles: 1', role: 'body' },
      { text: 'Subasta de Avenida Báltica', role: 'body' },
      { text: 'Puja más alta: $120', role: 'body' },
      { text: '…', role: 'body' },
    ])
  })
})

describe('buildConsole, the actions plate', () => {
  const plateOf = (match: MatchState<MonopolyView>, busy = false) =>
    consoleOf(match, null, 'tablero', busy).surfaces.find((surface) => surface.id === 'actions')
  const row = (index: number) => ({ x: 720, y: 352 + index * 32, width: 304, height: 32 })

  it('expands each offered action into one row, options included', () => {
    const plate = plateOf(
      matchWith('seat-0', {
        actions: [
          { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
          {
            name: 'pay_income_tax',
            prompt: 'Elegí impuesto',
            options: ['percent', 'flat'],
            freeform: false,
          },
        ],
      }),
    )

    expect(plate).toEqual({
      id: 'actions',
      rect: { x: 720, y: 352, width: 304, height: 160 },
      lines: [],
      actions: [
        { id: 'roll', label: 'Tirá los dados', enabled: true, rect: row(0) },
        {
          id: 'pay_income_tax:percent',
          label: 'Elegí impuesto: percent',
          enabled: true,
          rect: row(1),
        },
        { id: 'pay_income_tax:flat', label: 'Elegí impuesto: flat', enabled: true, rect: row(2) },
      ],
    })
  })

  it('prints every property action, disabling the ones the server did not offer', () => {
    const plate = plateOf(
      matchWith('seat-0', {
        players: [{ ...player('seat-0'), properties: [1] }, player('seat-1')],
        actions: [{ name: 'build', prompt: 'Construí', options: ['1'], freeform: false }],
      }),
    )

    expect(plate?.actions).toEqual([
      {
        id: 'build:1',
        label: 'Construí en Avenida Mediterráneo · $50',
        enabled: true,
        rect: row(0),
      },
      {
        id: 'sell:1',
        label: 'Vendé en Avenida Mediterráneo · +$25',
        enabled: false,
        rect: row(1),
      },
      {
        id: 'mortgage:1',
        label: 'Hipotecá en Avenida Mediterráneo · +$30',
        enabled: false,
        rect: row(2),
      },
      {
        id: 'unmortgage:1',
        label: 'Levantá la hipoteca en Avenida Mediterráneo · −$33',
        enabled: false,
        rect: row(3),
      },
    ])
  })

  it('keeps the building actions off a property that is not a street', () => {
    const plate = plateOf(
      matchWith('seat-0', {
        players: [{ ...player('seat-0'), properties: [5] }, player('seat-1')],
        actions: [{ name: 'mortgage', prompt: 'Hipotecá', options: ['5'], freeform: false }],
      }),
    )

    expect(plate?.actions.map((action) => action.id)).toEqual(['mortgage:5', 'unmortgage:5'])
    expect(plate?.actions[0].label).toBe('Hipotecá en Ferrocarril Reading · +$100')
  })

  it('skips the actions another block owns and the freeform ones', () => {
    const model = consoleOf(
      matchWith('seat-0', {
        actions: [
          { name: 'accept', prompt: 'Aceptá', options: ['1'], freeform: false },
          { name: 'reject', prompt: 'Rechazá', options: ['1'], freeform: false },
          { name: 'withdraw', prompt: 'Retirá', options: ['1'], freeform: false },
          { name: 'confirm_card', prompt: 'Aceptá la carta', options: [], freeform: false },
          { name: 'propose', prompt: 'Proponé', options: [], freeform: true },
        ],
      }),
      null,
      'tablero',
    )

    const plate = model.surfaces.find((surface) => surface.id === 'actions')

    expect(plate?.actions.map((action) => action.id)).toEqual(['trade:open'])
  })

  it('disables every row while the panel is busy', () => {
    const plate = plateOf(
      matchWith('seat-0', {
        actions: [{ name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false }],
      }),
      true,
    )

    expect(plate?.actions.every((action) => !action.enabled)).toBe(true)
  })

  it('cuts the plate at five rows and ends it with an ellipsis row', () => {
    const plate = plateOf(
      matchWith('seat-0', {
        players: [{ ...player('seat-0'), properties: [1, 3] }, player('seat-1')],
        actions: [{ name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false }],
      }),
    )

    expect(plate?.actions).toEqual([
      { id: 'roll', label: 'Tirá los dados', enabled: true, rect: row(0) },
      {
        id: 'build:1',
        label: 'Construí en Avenida Mediterráneo · $50',
        enabled: false,
        rect: row(1),
      },
      { id: 'sell:1', label: 'Vendé en Avenida Mediterráneo · +$25', enabled: false, rect: row(2) },
      {
        id: 'mortgage:1',
        label: 'Hipotecá en Avenida Mediterráneo · +$30',
        enabled: false,
        rect: row(3),
      },
      { id: 'more', label: '…', enabled: false, rect: row(4) },
    ])
  })
})

describe('buildConsole, the open-trade row', () => {
  const propose = { name: 'propose', prompt: 'Proponé', options: [], freeform: true }
  const row = (index: number) => ({ x: 720, y: 352 + index * 32, width: 304, height: 32 })

  it('offers a Comercio row first while a trade can be proposed and none is open', () => {
    const model = consoleOf(
      matchWith('seat-0', {
        players: [{ ...player('seat-0'), properties: [1] }, player('seat-1')],
        actions: [
          propose,
          { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
        ],
      }),
    )
    const plate = model.surfaces.find((surface) => surface.id === 'actions')

    expect(plate?.actions.slice(0, 2)).toEqual([
      { id: 'trade:open', label: 'Comercio', enabled: true, rect: row(0) },
      { id: 'roll', label: 'Tirá los dados', enabled: true, rect: row(1) },
    ])
  })

  it('leaves the Comercio row out once the trade plate is open', () => {
    const model = consoleOf(
      matchWith('seat-0', {
        players: [{ ...player('seat-0'), properties: [1] }, player('seat-1')],
        actions: [propose],
      }),
      null,
      'tablero',
      false,
      true,
    )

    const plate = model.surfaces.find((surface) => surface.id === 'actions')

    expect(plate?.actions.some((action) => action.id === 'trade:open')).toBe(false)
  })

  it('offers no Comercio row without a seat or without the propose action', () => {
    const spectator = consoleOf(matchWith('seat-0', { you: undefined, actions: [propose] }))
    const noPropose = consoleOf(matchWith('seat-0', { actions: [] }))

    expect(spectator.surfaces.some((surface) => surface.id === 'actions')).toBe(false)
    expect(noPropose.surfaces.some((surface) => surface.id === 'actions')).toBe(false)
  })
})

describe('buildConsole, the bid ladder leaves the actions plate during an auction', () => {
  it('keeps bid and pass off the actions plate while an auction is open', () => {
    const model = consoleOf(
      matchWith('seat-0', {
        auction: { space: 3, high_bid: 120, high_bidder: 'seat-0', waiting_for: ['seat-1'] },
        actions: [
          { name: 'bid', prompt: 'Pujá', options: ['121'], freeform: false },
          { name: 'pass', prompt: 'Pasá la subasta.', options: [], freeform: false },
        ],
      }),
    )
    const plate = model.surfaces.find((surface) => surface.id === 'actions')

    expect(plate?.actions ?? []).toEqual([])
  })
})
