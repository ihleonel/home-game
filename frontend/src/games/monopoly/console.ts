/**
 * What the console says: the plates' content, read from the same view the board
 * draws.
 *
 * This is the single source of truth for the console (S7 of
 * ``monopoly-full-3d.md``). Three readers consume it and none of them decides
 * content on its own: the painter draws these lines, the scene places these
 * rects, and the accessible mirror announces these strings. The suite cannot
 * mount WebGL, so the mirror is also the only oracle for what the canvas says.
 *
 * Pure and state-free, like the board: it receives the turned state instead of
 * choosing it.
 */

import type { MatchState } from '../registry'
import { isPurchasable, spaceAt } from './board'
import {
  GROUP_LABELS,
  KIND_LABELS,
  deckLabel,
  displaySpaceName,
  formatMoney,
  seatName,
} from './display'
import {
  RENT_ROW_LABELS,
  deedFor,
  levelLabel,
  mortgageLiftCost,
  mortgageValue,
  purchasePrice,
  rentForLevel,
} from './deeds'
import { PANEL_OWNED_ACTIONS, PROPERTY_ACTIONS, optionLabel } from './actions'
import { OPENING_PANE, PANES } from './panes'
import type { MonopolyPane } from './panes'
import type { ConsoleModel, Surface, SurfaceText } from './surface'
import type { MonopolyView } from './view'

/**
 * The console's canvas, in texture pixels.
 *
 * The console is one texture, so this is the budget every plate shares. It is
 * twice as wide as tall because the near band is a strip, the way a printed
 * board's legend runs along its edge.
 */
export const CONSOLE_SIZE = { width: 1024, height: 512 }

/**
 * The readout band, along the near edge of the table.
 *
 * It stops at 720 pixels so the actions can take the corner beside it without
 * one plate having to know the other's content.
 */
export const READOUT_RECT = { x: 0, y: 352, width: 720, height: 160 }

/**
 * The printed tabs, along the top band of the console (S5).
 *
 * One band and one third per view, in ``PANES`` order, so the strip the table
 * shows and the strip the mirror announces are the same list read twice. The
 * band sits clear of the detail card and the readout, the way a printed board
 * keeps its list of sections on the border and not over the play area.
 */
export const TABS_RECT = { x: 0, y: 0, width: 1024, height: 64 }

/**
 * The two section plates of the console (S5, T11).
 *
 * The left half of the atlas, clear of the detail card on the right and of the
 * readout band below, is ground for the table view and the wallet view, in
 * ``PANES`` order. The rects live here already because the section camera
 * frames them (T10) before T11 prints their content.
 */
export const MESA_RECT = { x: 0, y: 64, width: 320, height: 288 }
export const CARTERA_RECT = { x: 320, y: 64, width: 320, height: 288 }

/**
 * The tapped space's card, on the right side of the console and above the
 * readout band.
 *
 * Wide enough for a rent schedule to be read as a table rather than wrapped into
 * a paragraph, and clear of the near band so a card and the readout can be on
 * screen together without one covering the other.
 */
export const DETAIL_RECT = { x: 640, y: 64, width: 384, height: 288 }

/**
 * The match state as text: whose turn it is, the last throw, the card it drew
 * and the auction that is open.
 *
 * The wording is the strip's, unchanged, because the mirror keeps announcing
 * the same sentence the player read before this increment. The deck's printed
 * name comes from ``deckLabel`` and the space's from ``board.ts``, not from
 * second tables here: the piles and the cells of the ring are labelled by those
 * same functions, and a deck or a street spelled two ways on one screen is the
 * drift this model exists to prevent.
 *
 * An absent throw, card or auction leaves no line at all: the readout is a list
 * of sentences, not a form with empty fields, so a missing fact cannot print a
 * blank row for the player to interpret.
 */
function readout(match: MatchState<MonopolyView>): Surface {
  const { view } = match
  const turn = view.turn === null ? 'Sin turno' : `Turno de ${seatName(match, view.turn)}`
  const lines: SurfaceText[] = [{ text: turn, role: 'title' }]
  if (view.last_roll !== null) {
    lines.push({
      text: `Última tirada: ${view.last_roll[0]} y ${view.last_roll[1]}`,
      role: 'body',
    })
  }
  if (view.last_card !== null) {
    lines.push({
      text: `${deckLabel(view.last_card.deck)}: ${view.last_card.title}`,
      role: 'body',
    })
  }
  if (view.auction !== null) {
    lines.push({ text: `Subasta de ${spaceAt(view.auction.space).name}`, role: 'body' })
  }
  return {
    id: 'readout',
    rect: READOUT_RECT,
    lines,
    actions: [],
  }
}

/**
 * The printed rent schedule of a street, one line per row of the deed.
 *
 * Reference data only: the rent actually owed is the server's decision. Every
 * value goes through ``rentForLevel`` and every label through
 * ``RENT_ROW_LABELS``, the same two the table's own chart reads, so the card
 * and the legend cannot spell a rent two ways.
 */
function rentRows(index: number): SurfaceText[] {
  const deed = deedFor(index)
  const values = [
    rentForLevel(deed, 0),
    deed.setRent,
    rentForLevel(deed, 1),
    rentForLevel(deed, 2),
    rentForLevel(deed, 3),
    rentForLevel(deed, 4),
    rentForLevel(deed, 5),
  ]
  return RENT_ROW_LABELS.map((label, level) => ({
    text: `${label}: ${formatMoney(values[level])}`,
    role: 'body',
  }))
}

/**
 * The tapped space as a card: what it is, which group it belongs to, what it
 * costs, the rents it prints and who holds it.
 *
 * The same sources the board and the table's centre print: the name, the kind
 * and the group come from ``board.ts``, the money from ``deeds.ts`` through
 * ``purchasePrice``, ``rentRows``, ``mortgageValue`` and ``mortgageLiftCost``,
 * and the two facts that live on the view — the development level and the
 * owner seat — from ``view.buildings`` and ``view.owners``, keyed by string
 * because the state is ``jsonb``. A space nobody can buy prints no price, no
 * owner and no mortgage, the same way the strip omits them.
 */
function detail(match: MatchState<MonopolyView>, selected: number): Surface {
  const space = spaceAt(selected)
  const { view } = match
  const level: number | undefined = view.buildings[String(space.index)]
  const ownerSeat: string | undefined = view.owners[String(space.index)]
  const owner = ownerSeat === undefined ? null : seatName(match, ownerSeat)
  const mortgaged = view.mortgaged[String(space.index)] === true
  const name = displaySpaceName(space)
  const lines: SurfaceText[] = [{ text: name, role: 'title' }]
  if (name !== KIND_LABELS[space.kind]) {
    lines.push({ text: KIND_LABELS[space.kind], role: 'label' })
  }
  if (space.group !== null) {
    lines.push({ text: GROUP_LABELS[space.group], role: 'label' })
  }
  if (isPurchasable(space)) {
    lines.push({ text: `Precio: ${formatMoney(purchasePrice(space.index))}`, role: 'value' })
  }
  if (space.kind === 'street') {
    lines.push(...rentRows(space.index))
  }
  if (level !== undefined) {
    lines.push({ text: `Edificios: ${levelLabel(level)}`, role: 'body' })
  }
  if (mortgaged && isPurchasable(space)) {
    lines.push({
      text: `Hipotecada · Valor ${formatMoney(mortgageValue(space.index))} · Levantar ${formatMoney(mortgageLiftCost(space.index))}`,
      role: 'value',
    })
  }
  if (isPurchasable(space)) {
    lines.push({ text: `Dueño: ${owner ?? 'Sin dueño'}`, role: 'body' })
  }
  return { id: 'detail', rect: DETAIL_RECT, lines, actions: [] }
}

/**
 * The printed names of a set of board indexes, or ``nada`` when there are none.
 *
 * Shared by the table's offers block and the console's table plate so the two
 * readers spell a property set the same way.
 */
export function propertyNames(indexes: number[]): string {
  if (indexes.length === 0) return 'nada'
  return indexes.map((index) => spaceAt(index).name).join(', ')
}

/**
 * The actions plate, in the corner beside the readout band.
 *
 * It starts at the readout's right edge, which is why that band stops at 720
 * pixels: the two plates share the near edge without either knowing the other's
 * content.
 */
export const ACTIONS_RECT = { x: 720, y: 352, width: 304, height: 160 }

/** One action row's height; five of them fill the plate. */
const ACTION_ROW = 32

/** How many rows the actions plate prints before it cuts with an ellipsis. */
const ACTION_ROWS = 5

/** The property kinds, in the fixed order the plate lists them. */
const PROPERTY_KINDS = ['build', 'sell', 'mortgage', 'unmortgage'] as const

/**
 * The verbs the plate falls back to when the server does not offer the action
 * and therefore sends no prompt, worded like the server's own prompts.
 */
const PROPERTY_PROMPTS: Record<(typeof PROPERTY_KINDS)[number], string> = {
  build: 'Construí',
  sell: 'Vendé',
  mortgage: 'Hipotecá',
  unmortgage: 'Levantá la hipoteca',
}

/**
 * The offered actions as pressable rows (S1, T12).
 *
 * Generic actions come first, in the server's order, expanded per option; the
 * actions another block owns (offers, the card dialog) and the freeform ones
 * (the trade form) are not printed here. Then every property action the viewer
 * could take, in board order and in the fixed kind order: the ones the server
 * offers are enabled, the rest stay printed and disabled, which is the whole
 * point of reading their state from the view. A plate with nothing to offer
 * does not exist, the same way the detail plate appears only with a tap.
 */
function actions(
  match: MatchState<MonopolyView>,
  busy: boolean,
  tradeOpen: boolean,
): Surface | null {
  const { view } = match
  const own = view.players.find((player) => player.seat === view.you)
  const entries: { id: string; label: string; enabled: boolean }[] = []
  if (own !== undefined && view.actions.some((action) => action.name === 'propose') && !tradeOpen) {
    entries.push({ id: 'trade:open', label: 'Comercio', enabled: !busy })
  }
  for (const action of view.actions) {
    if (
      PANEL_OWNED_ACTIONS.has(action.name) ||
      PROPERTY_ACTIONS.has(action.name) ||
      action.freeform ||
      (view.auction !== null && (action.name === 'bid' || action.name === 'pass'))
    ) {
      continue
    }
    if (action.options.length === 0) {
      entries.push({ id: action.name, label: action.prompt, enabled: !busy })
      continue
    }
    for (const option of action.options) {
      entries.push({
        id: `${action.name}:${option}`,
        label: optionLabel(action, option, view.buildings),
        enabled: !busy,
      })
    }
  }
  if (own !== undefined) {
    for (const index of [...own.properties].sort((a, b) => a - b)) {
      const space = spaceAt(index)
      if (!isPurchasable(space)) continue
      for (const kind of PROPERTY_KINDS) {
        if ((kind === 'build' || kind === 'sell') && space.kind !== 'street') continue
        const server = view.actions.find((action) => action.name === kind)
        const prompt = server?.prompt ?? PROPERTY_PROMPTS[kind]
        entries.push({
          id: `${kind}:${index}`,
          label: optionLabel(
            { name: kind, prompt, options: [], freeform: false },
            String(index),
            view.buildings,
          ),
          enabled: !busy && server !== undefined && server.options.includes(String(index)),
        })
      }
    }
  }
  if (entries.length === 0) return null
  const rows: { id: string; label: string; enabled: boolean }[] = entries.slice(0, ACTION_ROWS)
  if (entries.length > ACTION_ROWS) {
    rows[ACTION_ROWS - 1] = { id: 'more', label: '…', enabled: false }
  }
  return {
    id: 'actions',
    rect: ACTIONS_RECT,
    lines: [],
    actions: rows.map((entry, index) => ({
      ...entry,
      rect: {
        x: ACTIONS_RECT.x,
        y: ACTIONS_RECT.y + index * ACTION_ROW,
        width: ACTIONS_RECT.width,
        height: ACTION_ROW,
      },
    })),
  }
}

/**
 * How many lines one section plate prints before it truncates.
 *
 * The plate is 288 px tall with 18 px of padding and the painter's body line
 * advances 30.8 px, so a title plus six body lines is the most that fits inside
 * the border (S7: the model decides the cut, the painter never clips).
 */
export const PANE_MAX_LINES = 7

/** A plate's lines cut to the budget, the last one an ellipsis when it overflows. */
function capped(lines: SurfaceText[]): SurfaceText[] {
  if (lines.length <= PANE_MAX_LINES) return lines
  return [...lines.slice(0, PANE_MAX_LINES - 1), { text: '…', role: 'body' }]
}

/**
 * The seat's own estate as a compact plate (S1, T11): the wallet view's facts
 * and one line per property in board order.
 */
function cartera(match: MatchState<MonopolyView>): Surface {
  const { view } = match
  const own = view.players.find((player) => player.seat === view.you) ?? null
  const lines: SurfaceText[] = [{ text: 'Tu situación', role: 'title' }]
  if (own === null) {
    lines.push({ text: 'Estás como espectador.', role: 'body' })
  } else {
    lines.push({ text: `Capital: ${formatMoney(own.cash)}`, role: 'body' })
    if (own.in_jail) {
      lines.push({
        text: `En la cárcel (${own.jail_turns} ${own.jail_turns === 1 ? 'turno' : 'turnos'})`,
        role: 'body',
      })
    }
    if (own.jail_cards > 0) {
      lines.push({ text: `Cartas de «Salí de la cárcel gratis»: ${own.jail_cards}`, role: 'body' })
    }
    lines.push({ text: 'Tus propiedades', role: 'label' })
    if (own.properties.length === 0) {
      lines.push({ text: 'Todavía no tenés propiedades.', role: 'body' })
    } else {
      for (const index of [...own.properties].sort((a, b) => a - b)) {
        const level = view.buildings[String(index)]
        const suffix = level === undefined ? '' : ` · ${levelLabel(level)}`
        const mortgaged = view.mortgaged[String(index)] === true ? ' · Hipotecada' : ''
        lines.push({ text: `${spaceAt(index).name}${suffix}${mortgaged}`, role: 'body' })
      }
    }
  }
  return { id: 'pane', rect: CARTERA_RECT, lines: capped(lines), actions: [] }
}

/**
 * The whole table as a compact plate (S1, T11): the roster, the bank, the open
 * auction and the open offers. The trade form is a form and lands with the
 * mirror inputs (T13), so it prints nothing here yet.
 */
function mesa(match: MatchState<MonopolyView>): Surface {
  const { view } = match
  const lines: SurfaceText[] = [{ text: 'Mesa', role: 'title' }]
  for (const player of view.players) {
    const name = seatName(match, player.seat)
    const you = player.seat === view.you ? ' (tú)' : ''
    const jail = player.in_jail ? ' · En la cárcel' : ''
    const out = player.eliminated ? ' · Fuera de la partida' : ''
    lines.push({
      text: `${name}${you} · ${formatMoney(player.cash)} · ${displaySpaceName(spaceAt(player.position))}${jail}${out}`,
      role: 'body',
    })
  }
  if (view.bank !== null) {
    lines.push({ text: `Casas: ${view.bank.houses} · Hoteles: ${view.bank.hotels}`, role: 'body' })
  }
  if (view.auction !== null) {
    const { auction } = view
    const noBids = auction.high_bid === 0 && auction.high_bidder === null
    lines.push({ text: `Subasta de ${spaceAt(auction.space).name}`, role: 'body' })
    lines.push({
      text: `Puja más alta: ${noBids ? 'Todavía no hay pujas.' : formatMoney(auction.high_bid)}`,
      role: 'body',
    })
    if (auction.high_bidder !== null) {
      const you = auction.high_bidder === view.you ? ' (tú)' : ''
      lines.push({
        text: `Mayor postor: ${seatName(match, auction.high_bidder)}${you}`,
        role: 'body',
      })
    }
    const waiting = auction.waiting_for.map((seat) => seatName(match, seat))
    lines.push({
      text:
        waiting.length === 0
          ? 'No queda nadie por pujar.'
          : `Esperando la puja de ${waiting.join(', ')}.`,
      role: 'body',
    })
  }
  for (const offer of view.offers) {
    const proposer = seatName(match, offer.proposer)
    lines.push({
      text: `${proposer} entrega ${propertyNames(offer.give.properties)} y ${formatMoney(offer.give.cash)}.`,
      role: 'body',
    })
    lines.push({
      text: `${proposer} pide ${propertyNames(offer.want.properties)} y ${formatMoney(offer.want.cash)}.`,
      role: 'body',
    })
    if (!offer.valid) {
      lines.push({ text: 'Ya no es aceptable.', role: 'body' })
    }
  }
  return { id: 'pane', rect: MESA_RECT, lines: capped(lines), actions: [] }
}

/**
 * The three views as pressable tabs, one third of the top band each.
 *
 * The open view is ``enabled: false``: its tab is printed as the one the table
 * already shows, so pressing it again is not an action (S5). The others carry
 * the view they switch to as their id, which is what the press handler reads.
 */
function tabs(pane: MonopolyPane): Surface {
  const width = TABS_RECT.width / PANES.length
  return {
    id: 'tabs',
    rect: TABS_RECT,
    lines: [],
    actions: PANES.map(({ key, label }, index) => ({
      id: key,
      label,
      enabled: key !== pane,
      rect: { x: TABS_RECT.x + index * width, y: TABS_RECT.y, width, height: TABS_RECT.height },
    })),
  }
}

/**
 * The tapped space's card, or ``null`` when nothing is tapped: the same plate
 * the console model carries, read by the HUD's detail card.
 */
export function detailSurface(
  match: MatchState<MonopolyView>,
  selected: number | null,
): Surface | null {
  return selected === null ? null : detail(match, selected)
}

/**
 * The closing sentence of a finished match, shared by the HUD banner and the
 * accessible mirror so both announce the result with one voice.
 */
export function winnerLine(view: MonopolyView, match: MatchState<MonopolyView>): string {
  if (!view.winner) return 'La partida ha terminado.'
  if (view.winner === view.you) return 'Has ganado la partida.'
  return `Ha ganado ${seatName(match, view.winner)}.`
}

/**
 * The section plate the HUD overlay prints for the open section, or ``null``
 * on the board tab: same content the console model carries, without building
 * the plates no reader uses any more.
 */
export function sectionSurface(
  match: MatchState<MonopolyView>,
  pane: MonopolyPane,
): Surface | null {
  if (pane === 'cartera') return cartera(match)
  if (pane === 'mesa') return mesa(match)
  return null
}

/** Everything the console shows for this state of the match. */
export function buildConsole(
  match: MatchState<MonopolyView>,
  selected: number | null,
  pane: MonopolyPane = OPENING_PANE,
  busy = false,
  tradeOpen = false,
): ConsoleModel {
  const surfaces: Surface[] = [readout(match)]
  if (selected !== null) {
    surfaces.push(detail(match, selected))
  }
  if (pane === 'cartera') {
    surfaces.push(cartera(match))
  }
  if (pane === 'mesa') {
    surfaces.push(mesa(match))
  }
  const plate = actions(match, busy, tradeOpen)
  if (plate !== null) {
    surfaces.push(plate)
  }
  surfaces.push(tabs(pane))
  return { surfaces }
}
