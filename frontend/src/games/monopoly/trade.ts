/**
 * The trade draft and its pure helpers (S3, T13).
 *
 * The draft is only the client's copy of one ``propose`` value: the receiver,
 * the properties to hand over and to ask for, and the two amounts. It never
 * decides whether the trade is legal -- S4 does that on the server -- and it is
 * thrown away once the composed value is submitted. Both the HTML negotiation
 * block and the console's trade plate read these helpers.
 */

import { spaceAt } from './board'
import { seatName } from './display'
import type { ConsoleModel, SurfaceText } from './surface'
import type { MonopolyView } from './view'
import type { MatchState } from '../registry'

/** The trade plate's own texture, in pixels: an elevated plate, not the console. */
export const TRADE_SIZE = { width: 512, height: 512 }

/** The whole trade texture is one plate. */
export const TRADE_RECT = { x: 0, y: 0, width: 512, height: 512 }

/** One row's height and vertical pitch, and where the first row starts. */
const TRADE_ROW = 32
const TRADE_PITCH = 36
const TRADE_FIRST_ROW = 160

/** How many rows the plate prints before it cuts with an ellipsis. */
const TRADE_ROWS = 9

/** The seats a trade can be proposed to: everyone else still in the match. */
export function tradeCandidates(view: MonopolyView): string[] {
  return view.players
    .filter((player) => player.seat !== view.you && !player.eliminated)
    .map((player) => player.seat)
}

/** The draft the negotiation block composes (S11). */
export type MonopolyTradeDraft = {
  receiver: string | null
  give: number[]
  want: number[]
  giveCash: number
  wantCash: number
}

/** The draft a screen opens on: no receiver, nothing marked, no cash. */
export const EMPTY_TRADE_DRAFT: MonopolyTradeDraft = {
  receiver: null,
  give: [],
  want: [],
  giveCash: 0,
  wantCash: 0,
}

/** Board indexes in board order, without repeats (S3). */
export function boardIndexList(indexes: number[]): string {
  return [...new Set(indexes)].sort((left, right) => left - right).join(',')
}

/**
 * Compose the canonical ``propose`` value (S3) from a draft, or ``null`` when
 * no receiver was picked yet.
 *
 * The grammar is the server's contract, not a rule this panel enforces:
 * comma-separated board indexes in board order with no spaces, integer amounts
 * never below zero, and the two sides joined by ``|``. The block composes
 * exactly this string and the server is free to reject it (S4).
 */
export function composeTradeValue(draft: MonopolyTradeDraft): string | null {
  if (draft.receiver === null) return null
  const giveCash = Math.max(0, Math.trunc(draft.giveCash))
  const wantCash = Math.max(0, Math.trunc(draft.wantCash))
  return (
    `to=${draft.receiver};give=${boardIndexList(draft.give)};cash=${giveCash}` +
    `|want=${boardIndexList(draft.want)};cash=${wantCash}`
  )
}

/** Add or remove one board index from a draft selection. */
export function toggleIndex(indexes: number[], index: number): number[] {
  return indexes.includes(index)
    ? indexes.filter((candidate) => candidate !== index)
    : [...indexes, index]
}

/** An amount from a number input, clamped to ``[0, max]``; empty reads ``0``. */
export function clampedCash(raw: string, max: number): number {
  const parsed = Number.parseInt(raw, 10)
  if (Number.isNaN(parsed)) return 0
  return Math.min(Math.max(parsed, 0), Math.max(max, 0))
}

/**
 * The trade form as an elevated plate (S3, T13).
 *
 * One plate of its own texture: the console's atlas is full, and the form is a
 * thing the player opens over the table anyway. Lines carry the title and the
 * state that left a side empty; every control is a row, so the same press rule
 * the console uses reaches it. Cash rows paint the draft's current value: the
 * typing itself lives in the mirror's own ``<input>``.
 */
export function buildTrade(
  match: MatchState<MonopolyView>,
  trade: MonopolyTradeDraft,
  busy: boolean,
): ConsoleModel {
  const { view } = match
  const own = view.players.find((player) => player.seat === view.you) ?? null
  const receiver =
    trade.receiver === null
      ? null
      : (view.players.find((player) => player.seat === trade.receiver) ?? null)
  const ownProperties = [...(own?.properties ?? [])].sort((a, b) => a - b)
  const receiverProperties = [...(receiver?.properties ?? [])].sort((a, b) => a - b)
  const lines: SurfaceText[] = [{ text: 'Comercio', role: 'title' }]
  if (ownProperties.length === 0) {
    lines.push({ text: 'No tenés propiedades para entregar.', role: 'body' })
  }
  if (receiver === null) {
    lines.push({ text: 'Elegí un receptor para ver sus propiedades.', role: 'body' })
  } else if (receiverProperties.length === 0) {
    lines.push({ text: 'Ese asiento no tiene propiedades.', role: 'body' })
  }
  const entries: { id: string; label: string; enabled: boolean }[] = [
    {
      id: 'trade:receiver',
      label: `Receptor: ${receiver === null ? 'Elegí un asiento' : seatName(match, receiver.seat)}`,
      enabled: !busy,
    },
  ]
  for (const index of ownProperties) {
    entries.push({
      id: `trade:give:${index}`,
      label: `Entregar: ${spaceAt(index).name}${trade.give.includes(index) ? ' ✓' : ''}`,
      enabled: !busy,
    })
  }
  for (const index of receiverProperties) {
    entries.push({
      id: `trade:want:${index}`,
      label: `Pedir: ${spaceAt(index).name}${trade.want.includes(index) ? ' ✓' : ''}`,
      enabled: !busy,
    })
  }
  entries.push(
    { id: 'trade:cash:give', label: `Efectivo que entregás: ${trade.giveCash}`, enabled: !busy },
    { id: 'trade:cash:want', label: `Efectivo que pedís: ${trade.wantCash}`, enabled: !busy },
    {
      id: 'trade:send',
      label: 'Proponer el trato',
      enabled: !busy && composeTradeValue(trade) !== null,
    },
    { id: 'trade:close', label: 'Cerrar', enabled: true },
  )
  const rows: { id: string; label: string; enabled: boolean }[] = entries.slice(0, TRADE_ROWS)
  if (entries.length > TRADE_ROWS) {
    rows[TRADE_ROWS - 1] = { id: 'more', label: '…', enabled: false }
  }
  return {
    surfaces: [
      {
        id: 'dialog',
        rect: TRADE_RECT,
        lines,
        actions: rows.map((entry, index) => ({
          ...entry,
          rect: {
            x: 16,
            y: TRADE_FIRST_ROW + index * TRADE_PITCH,
            width: 480,
            height: TRADE_ROW,
          },
        })),
      },
    ],
  }
}

/** What a press on the trade plate asks the caller to do. */
export type TradePress =
  | { kind: 'receiver' }
  | { kind: 'give'; index: number }
  | { kind: 'want'; index: number }
  | { kind: 'cash'; side: 'give' | 'want' }
  | { kind: 'send' }
  | { kind: 'close' }

/**
 * The next receiver in the candidate ring: none -> first -> ... -> none.
 *
 * A current seat that is no longer a candidate (eliminated while composing)
 * starts over at the first candidate instead of stranding the row.
 */
export function nextReceiver(current: string | null, candidates: string[]): string | null {
  if (candidates.length === 0) return null
  const at = current === null ? -1 : candidates.indexOf(current)
  if (at === -1) return candidates[0]
  return candidates[at + 1] ?? null
}

/** The draft after one press on the trade plate, leaving it alone for cash, send and close. */
export function applyTradePress(
  trade: MonopolyTradeDraft,
  candidates: string[],
  press: TradePress,
): MonopolyTradeDraft {
  switch (press.kind) {
    case 'receiver':
      return { ...trade, receiver: nextReceiver(trade.receiver, candidates), want: [] }
    case 'give':
      return { ...trade, give: toggleIndex(trade.give, press.index) }
    case 'want':
      return { ...trade, want: toggleIndex(trade.want, press.index) }
    default:
      return trade
  }
}

/**
 * The trade press an action id names, or ``null`` for an id that is not a
 * trade row. Shared by the console pick and the HUD modal so both read the
 * plate's ids the same way.
 */
export function tradePressFromId(id: string): TradePress | null {
  if (id === 'trade:receiver') return { kind: 'receiver' }
  if (id === 'trade:cash:give') return { kind: 'cash', side: 'give' }
  if (id === 'trade:cash:want') return { kind: 'cash', side: 'want' }
  if (id === 'trade:send') return { kind: 'send' }
  if (id === 'trade:close') return { kind: 'close' }
  const give = /^trade:give:(\d+)$/.exec(id)
  if (give !== null) return { kind: 'give', index: Number(give[1]) }
  const want = /^trade:want:(\d+)$/.exec(id)
  if (want !== null) return { kind: 'want', index: Number(want[1]) }
  return null
}
