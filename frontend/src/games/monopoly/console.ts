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
  const lines: SurfaceText[] = [
    { text: space.name, role: 'title' },
    { text: KIND_LABELS[space.kind], role: 'label' },
  ]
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

/** Everything the console shows for this state of the match. */
export function buildConsole(
  match: MatchState<MonopolyView>,
  selected: number | null,
  pane: MonopolyPane = OPENING_PANE,
): ConsoleModel {
  const surfaces: Surface[] = [readout(match)]
  if (selected !== null) {
    surfaces.push(detail(match, selected))
  }
  surfaces.push(tabs(pane))
  return { surfaces }
}
