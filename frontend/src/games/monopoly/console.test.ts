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

/** The console for a match, with the tap and the open view the plate tests vary. */
function consoleOf(
  match: MatchState<MonopolyView>,
  selected: number | null = null,
  pane: MonopolyPane = 'tablero',
): ReturnType<typeof buildConsole> {
  return buildConsole(match, selected, pane)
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
      { text: 'GO', role: 'title' },
      { text: 'Salida', role: 'label' },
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
