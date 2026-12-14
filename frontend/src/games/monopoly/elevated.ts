/**
 * The elevated plates: the open auction and the drawn card dialog (S1, T14).
 *
 * Both are plates of their own texture above the table, like the trade plate:
 * the console atlas is full and these are things that appear over the table
 * while the match waits for the seat. The state comes from the view itself, so
 * no plate carries open state of its own: an auction plate exists while an
 * auction is open, a card plate while a card waits for its confirmation.
 */

import type { MatchState } from '../registry'
import { spaceAt } from './board'
import { deckLabel, formatMoney, seatName } from './display'
import type { ConsoleModel, SurfaceText } from './surface'
import type { MonopolyAction, MonopolyView } from './view'

/** The auction plate's own texture: its lines plus the bid ladder. */
export const AUCTION_SIZE = { width: 512, height: 448 }
export const AUCTION_RECT = { x: 0, y: 0, width: 512, height: 448 }

/** The card dialog plate's own texture: deck, title and the accept row. */
export const CARD_SIZE = { width: 512, height: 256 }
export const CARD_RECT = { x: 0, y: 0, width: 512, height: 256 }

const ROW_HEIGHT = 32
const ROW_PITCH = 36
const AUCTION_FIRST_ROW = 212
const AUCTION_ROWS = 6
const CARD_FIRST_ROW = 132

function row(index: number, firstRow: number) {
  return { x: 16, y: firstRow + index * ROW_PITCH, width: 480, height: ROW_HEIGHT }
}

/** The auction's server actions as rows: bid steps carry money, pass its prompt. */
function auctionEntries(actions: MonopolyAction[], busy: boolean) {
  const entries: { id: string; label: string; enabled: boolean }[] = []
  for (const action of actions) {
    if (action.name !== 'bid' && action.name !== 'pass') continue
    if (action.options.length === 0) {
      entries.push({ id: action.name, label: action.prompt, enabled: !busy })
      continue
    }
    for (const option of action.options) {
      const amount = Number(option)
      entries.push({
        id: `${action.name}:${option}`,
        label:
          action.name === 'bid' && !Number.isNaN(amount)
            ? `${action.prompt}: ${formatMoney(amount)}`
            : `${action.prompt}: ${option}`,
        enabled: !busy,
      })
    }
  }
  return entries
}

/**
 * The elevated auction plate, or ``null`` while no auction is open.
 *
 * Lines carry the auction exactly as the table's panel prints it; the rows are
 * the server's own bid ladder and pass, which are the only values the server
 * accepts -- there is no free numeric bid to type, so there is no input.
 */
export function buildAuction(match: MatchState<MonopolyView>, busy: boolean): ConsoleModel | null {
  const { view } = match
  if (view.auction === null) return null
  const { auction } = view
  const noBids = auction.high_bid === 0 && auction.high_bidder === null
  const lines: SurfaceText[] = [
    { text: 'Subasta', role: 'title' },
    { text: `Casilla: ${spaceAt(auction.space).name}`, role: 'body' },
    {
      text: `Puja más alta: ${noBids ? 'Todavía no hay pujas.' : formatMoney(auction.high_bid)}`,
      role: 'body',
    },
  ]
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
  const entries = auctionEntries(view.actions, busy)
  const rows: { id: string; label: string; enabled: boolean }[] = entries.slice(0, AUCTION_ROWS)
  if (entries.length > AUCTION_ROWS) {
    rows[AUCTION_ROWS - 1] = { id: 'more', label: '…', enabled: false }
  }
  return {
    surfaces: [
      {
        id: 'dialog',
        rect: AUCTION_RECT,
        lines,
        actions: rows.map((entry, index) => ({ ...entry, rect: row(index, AUCTION_FIRST_ROW) })),
      },
    ],
  }
}

/**
 * The elevated card dialog, or ``null`` while no card waits for its answer.
 *
 * The same gate the HTML dialog applies: a pending card and a ``confirm_card``
 * offered by the server. The button label stays the server's prompt verbatim.
 */
export function buildCard(match: MatchState<MonopolyView>, busy: boolean): ConsoleModel | null {
  const { view } = match
  const pending = view.pending
  if (pending === null || pending.kind !== 'card') return null
  const accept = view.actions.find((action) => action.name === 'confirm_card')
  if (accept === undefined) return null
  return {
    surfaces: [
      {
        id: 'dialog',
        rect: CARD_RECT,
        lines: [
          { text: deckLabel(pending.deck), role: 'label' },
          { text: pending.title, role: 'title' },
        ],
        actions: [
          { id: accept.name, label: accept.prompt, enabled: !busy, rect: row(0, CARD_FIRST_ROW) },
        ],
      },
    ],
  }
}
