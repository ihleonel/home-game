/**
 * The game screen as pure HUD data (T9 of ``monopoly-go-look.md``): the top
 * bar with the seat chip and the cash, the turn bubble, the primary and
 * secondary action buttons, the bottom tab bar with waiting badges and the
 * section overlay (Cartera / Mesa) read from the console model.
 *
 * Runs in Node: the painter, the orthographic layer and the accessible mirror
 * all read this one screen (S4), and the pointer resolves through
 * ``pressedHud`` with the same command grammar as ``pressedAction``.
 */

import type { MatchState } from '../../registry'
import { PANEL_OWNED_ACTIONS, PROPERTY_ACTIONS, optionLabel } from '../actions'
import { detailSurface, sectionSurface, winnerLine } from '../console'
import { formatMoney, initialOf, seatIndexOf, seatName, seatTone } from '../display'
import { PANES } from '../panes'
import type { MonopolyPane } from '../panes'
import type { MonopolyView } from '../view'
import { HUD_PALETTE } from './hudTokens'
import { HUD_SCREEN, hudAt, hudScale } from './hudSurface'
import type { HudElement, HudIcon, HudScreen } from './hudSurface'

export type HudGameInput = {
  match: MatchState<MonopolyView>
  pane: MonopolyPane
  busy: boolean
  /** The cash the panel currently shows (animated), or the view's own cash. */
  cash?: number
  /** The virtual frame; the reference portrait screen when absent. */
  frame?: { width: number; height: number }
  /** The floating cash note, with its rise 0..1 while it climbs and fades. */
  popup?: { text: string; rise: number }
  /** Whether the trade modal is open, so its opening button steps aside. */
  tradeOpen?: boolean
  /** The tapped space, printed as the detail card on the board tab. */
  selected?: number | null
}

/** What a press on the HUD asks for. */
export type HudPress =
  | { kind: 'pane'; pane: MonopolyPane }
  | { kind: 'command'; name: string; value: string | null }

const TAB_ICONS: Record<MonopolyPane, HudIcon> = {
  tablero: 'board',
  cartera: 'wallet',
  mesa: 'table',
}

type Command = { id: string; name: string; label: string; enabled: boolean }

/** The server's offered actions expanded per option, in the server's order. */
function offeredCommands(view: MonopolyView, busy: boolean): Command[] {
  const commands: Command[] = []
  for (const action of view.actions) {
    if (PANEL_OWNED_ACTIONS.has(action.name) || action.freeform) continue
    if (action.options.length === 0) {
      commands.push({ id: action.name, name: action.name, label: action.prompt, enabled: !busy })
      continue
    }
    for (const option of action.options) {
      commands.push({
        id: `${action.name}:${option}`,
        name: action.name,
        label: optionLabel(action, option, view.buildings),
        enabled: !busy,
      })
    }
  }
  return commands
}

/** Everything the HUD shows in this state of the match. */
export function buildHud(input: HudGameInput): HudScreen {
  const { match, pane, busy } = input
  const { view } = match
  const frame = input.frame ?? HUD_SCREEN
  // Controls shrink with a short frame (mobile), so the board stays in sight.
  const s = hudScale(frame)
  const pad = 24 * s
  const tabsY = frame.height - pad - 150 * s
  const elements: HudElement[] = []
  const own = view.players.find((player) => player.seat === view.you) ?? null

  elements.push({
    id: 'hud:top',
    kind: 'panel',
    rect: { x: pad, y: pad, width: frame.width - 2 * pad, height: 140 * s },
    fill: HUD_PALETTE.panel,
  })
  const ownerName = own === null ? null : seatName(match, own.seat)
  const tone =
    own === null
      ? HUD_PALETTE.inkSoft
      : (seatTone(seatIndexOf(match.roster, own.seat)) ?? HUD_PALETTE.blue)
  elements.push({
    id: 'hud:seat',
    kind: 'badge',
    circle: true,
    rect: { x: pad + 16 * s, y: pad + 15 * s, width: 110 * s, height: 110 * s },
    text: ownerName === null ? 'ESP' : initialOf(ownerName),
    label: ownerName ?? 'Espectador',
    fill: tone,
    role: 'value',
  })
  if (own !== null) {
    elements.push({
      id: 'hud:cash',
      kind: 'bar',
      rect: { x: pad + 150 * s, y: pad + 28 * s, width: 560 * s, height: 84 * s },
      text: formatMoney(input.cash ?? own.cash),
      role: 'value',
      fill: HUD_PALETTE.red,
      icon: 'coin',
    })
  }
  // The two real shortcuts the game has, where the reference puts its shop and
  // missions buttons: the wallet and the table views.
  const quickWidth = 100 * s
  const quickGap = 12 * s
  const quickY = pad + 15 * s
  const quickRight = pad + 110 * s
  elements.push(
    {
      id: 'hud:open-cartera',
      kind: 'button',
      rect: { x: frame.width - quickRight - 2 * quickWidth - quickGap, y: quickY, width: quickWidth, height: 110 * s },
      text: 'Cartera',
      role: 'label',
      fill: HUD_PALETTE.paper,
      icon: 'wallet',
      label: 'Cartera',
      enabled: true,
    },
    {
      id: 'hud:open-mesa',
      kind: 'button',
      rect: { x: frame.width - quickRight - quickWidth, y: quickY, width: quickWidth, height: 110 * s },
      text: 'Mesa',
      role: 'label',
      fill: HUD_PALETTE.paper,
      icon: 'table',
      label: 'Mesa',
      enabled: true,
    },
  )
  if (
    pane === 'tablero' &&
    own !== null &&
    input.tradeOpen !== true &&
    view.actions.some((action) => action.name === 'propose')
  ) {
    elements.push({
      id: 'trade:open',
      kind: 'button',
      rect: { x: 48 * s, y: pad + 326 * s, width: 230 * s, height: 96 * s },
      text: 'Comercio',
      role: 'label',
      fill: HUD_PALETTE.gold,
      icon: 'cards',
      label: 'Comercio',
      enabled: !busy,
    })
  }
  if (input.popup !== undefined) {
    elements.push({
      id: 'hud:popup',
      kind: 'badge',
      rect: { x: pad + 160 * s, y: (150 - input.popup.rise * 70) * s, width: 320 * s, height: 64 * s },
      text: input.popup.text,
      role: 'body',
      fill: HUD_PALETTE.gold,
      enabled: true,
    })
  }
  if (pane === 'tablero') {
    const finished = view.finished && !view.ended_by_abandon && view.winner !== null
    const bubbleRect = {
      x: 120 * s,
      y: pad + 164 * s,
      width: frame.width - 240 * s,
      height: 150 * s,
    }
    if (finished) {
      elements.push({
        id: 'hud:winner',
        kind: 'bubble',
        rect: bubbleRect,
        text: winnerLine(view, match),
        role: 'title',
        fill: HUD_PALETTE.gold,
      })
    } else {
      const turnText =
        view.turn === null
          ? 'Sin turno'
          : view.turn === view.you
            ? '¡Tu turno! · Tirá los dados'
            : `Turno de ${seatName(match, view.turn)}`
      elements.push({
        id: 'hud:turn',
        kind: 'bubble',
        rect: bubbleRect,
        text: turnText,
        role: 'title',
        fill: HUD_PALETTE.panel,
      })
    }
    const tapped = detailSurface(match, input.selected ?? null)
    if (tapped !== null) {
      const all = tapped.lines.map((line) => line.text)
      const lines = all.length > 6 ? [...all.slice(0, 5), '…'] : all
      const cardWidth = 430 * s
      elements.push({
        id: 'hud:detail',
        kind: 'panel',
        rect: {
          x: frame.width - 48 * s - cardWidth,
          y: pad + 326 * s,
          width: cardWidth,
          height: (78 + lines.length * 48 + 20) * s,
        },
        lines,
        fill: HUD_PALETTE.panel,
      })
    }
  }

  if (pane !== 'tablero') {
    const plate = sectionSurface(match, pane)
    const lines = plate?.lines.map((line) => line.text) ?? []
    // Open offers answer here on the table overlay, with the very options the
    // server listed for each offer id.
    const responses: { id: string; label: string; fill: string; role: HudElement['role'] }[] =
      []
    if (pane === 'mesa') {
      const optionsOf = (name: string) =>
        new Set(view.actions.find((action) => action.name === name)?.options ?? [])
      const accepts = optionsOf('accept')
      const rejects = optionsOf('reject')
      const withdraws = optionsOf('withdraw')
      for (const openOffer of view.offers) {
        if (openOffer.valid && openOffer.receiver === view.you && accepts.has(openOffer.id)) {
          responses.push({
            id: `accept:${openOffer.id}`,
            label: 'Aceptar',
            fill: HUD_PALETTE.green,
            role: 'button',
          })
        }
        if (openOffer.receiver === view.you && rejects.has(openOffer.id)) {
          responses.push({
            id: `reject:${openOffer.id}`,
            label: 'Rechazar',
            fill: HUD_PALETTE.red,
            role: 'button',
          })
        }
        if (openOffer.proposer === view.you && withdraws.has(openOffer.id)) {
          responses.push({
            id: `withdraw:${openOffer.id}`,
            label: 'Retirar',
            fill: HUD_PALETTE.paper,
            role: 'body',
          })
        }
      }
    }
    const rowHeight = 70 * s
    const rowGap = 10 * s
    const top = 180 * s
    const baseHeight = (96 + lines.length * 48 + 12) * s
    const available = tabsY - 12 * s - top
    const maxRows = Math.max(0, Math.floor((available - baseHeight) / (rowHeight + rowGap)))
    const shown = responses.slice(0, maxRows)
    // The overlay owns the middle of the screen: the bubble and the action
    // buttons step aside so nothing covers the panel.
    elements.push({
      id: 'hud:pane',
      kind: 'panel',
      rect: {
        x: 60 * s,
        y: top,
        width: frame.width - 120 * s,
        height: baseHeight + shown.length * (rowHeight + rowGap),
      },
      lines,
      fill: HUD_PALETTE.panel,
    })
    shown.forEach((response, index) => {
      elements.push({
        id: response.id,
        kind: 'button',
        rect: {
          x: 92 * s,
          y: top + baseHeight + index * (rowHeight + rowGap),
          width: frame.width - 184 * s,
          height: rowHeight,
        },
        text: response.label,
        role: response.role,
        fill: response.fill,
        enabled: !busy,
      })
    })
  }

  const commands = offeredCommands(view, busy)
  // The circular button is the roll and nothing else: every other offered
  // action (a purchase, a payment, a build...) gets its own side button, so the
  // dice never turns into "Comprá".
  const primary = commands.find((command) => command.id === 'roll')
  const rest = commands.filter((command) => command !== primary)

  const rollSize = 270 * s
  const rollY = tabsY - 16 * s - rollSize
  const primaryRect = {
    x: (frame.width - rollSize) / 2,
    y: rollY,
    width: rollSize,
    height: rollSize,
  }
  if (pane === 'tablero') {
    elements.push(
      primary === undefined
        ? {
            id: 'noop',
            kind: 'button',
            rect: primaryRect,
            text: view.turn === view.you ? 'Elegí una acción' : 'Esperá tu turno',
            role: 'title',
            fill: HUD_PALETTE.gold,
            enabled: false,
            icon: 'dice',
            circle: true,
          }
        : {
            id: primary.id,
            kind: 'button',
            rect: primaryRect,
            text: primary.label,
            role: 'title',
            fill: HUD_PALETTE.gold,
            enabled: primary.enabled,
            icon: 'dice',
            circle: true,
          },
    )
    elements.push({
      id: 'hud:roll-badge',
      kind: 'badge',
      circle: true,
      rect: {
        x: primaryRect.x + rollSize * 0.72,
        y: primaryRect.y - 12 * s,
        width: 64 * s,
        height: 64 * s,
      },
      text: 'x1',
      role: 'body',
      fill: HUD_PALETTE.orange,
    })
  }

  // On a purchase decision the server sends both answers: Rechazar sits on the
  // left and Comprar on the right. Valueless progression commands (end turn,
  // pay the debt, bankruptcy) must always stay on screen, so they take the
  // side slots ahead of the option commands; the rest fall back to the first
  // option plus the ellipsis rule.
  const declineSlot = rest.find((command) => command.name === 'decline')
  const buySlot = rest.find((command) => command.name === 'buy')
  const valueless = rest.filter((command) => !command.id.includes(':'))
  const optionCommands = rest.filter((command) => command.id.includes(':'))
  let slots: (Command | { id: string; label: string; enabled: boolean })[]
  if (declineSlot !== undefined && buySlot !== undefined) {
    slots = [declineSlot, buySlot]
  } else if (valueless.length >= 2) {
    slots = [valueless[0], valueless[1]]
  } else if (valueless.length === 1) {
    const only = valueless[0]
    const other = rest.find((command) => command !== only)
    slots = other === undefined ? [only] : [other, only]
  } else {
    slots =
      optionCommands.length > 2
        ? [optionCommands[0], { id: 'hud:more', label: '…', enabled: false }]
        : optionCommands
  }
  if (pane === 'tablero' && slots.length > 0) {
    const slotWidth = 220 * s
    const sideY = tabsY - 16 * s - 160 * s
    slots.forEach((slot, index) => {
      const left = slots.length === 1 ? slot.id !== 'buy' : index === 0
      elements.push({
        id: slot.id,
        kind: 'button',
        rect: {
          x: left ? 48 * s : frame.width - 48 * s - slotWidth,
          y: sideY,
          width: slotWidth,
          height: 160 * s,
        },
        text: slot.label,
        role: 'button',
        fill: left ? HUD_PALETTE.green : HUD_PALETTE.blue,
        enabled: slot.enabled,
      })
    })
  }

  elements.push({
    id: 'hud:tabs',
    kind: 'panel',
    rect: { x: pad, y: tabsY, width: frame.width - 2 * pad, height: 150 * s },
    fill: HUD_PALETTE.panel,
  })
  const tabWidth = 320 * s
  const tabGap = 24 * s
  const tabsTotal = tabWidth * PANES.length + tabGap * (PANES.length - 1)
  const tabsStart = pad + (frame.width - 2 * pad - tabsTotal) / 2
  const openOffers = view.offers.length
  const propertyActions = commands.filter((command) => PROPERTY_ACTIONS.has(command.name)).length
  PANES.forEach(({ key, label }, index) => {
    const x = tabsStart + index * (tabWidth + tabGap)
    elements.push({
      id: `tab:${key}`,
      kind: 'button',
      rect: { x, y: tabsY + 12 * s, width: tabWidth, height: 126 * s },
      text: label,
      role: 'body',
      fill: HUD_PALETTE.paper,
      icon: TAB_ICONS[key],
      active: pane === key,
      enabled: true,
    })
    const waiting = key === 'mesa' ? openOffers : key === 'cartera' ? propertyActions : 0
    if (waiting > 0) {
      elements.push({
        id: `tab-badge:${key}`,
        kind: 'badge',
        rect: { x: x + tabWidth - 40 * s, y: tabsY + 2 * s, width: 52 * s, height: 52 * s },
        text: String(waiting),
        role: 'value',
        fill: HUD_PALETTE.red,
      })
    }
  })

  return { elements }
}

/**
 * Whether an action and value are among the ones the current view offers.
 *
 * The HUD screen is a snapshot: a double tap, or a tap arriving before the
 * next poll repaints it, can ask for an action (or an offer option) the server
 * has already resolved, and submitting it earns a rejected play. The dispatch
 * checks this guard first and drops the stale press instead.
 */
export function commandOffered(
  view: MonopolyView,
  name: string,
  value: string | null,
): boolean {
  const action = view.actions.find((candidate) => candidate.name === name)
  if (action === undefined) return false
  if (action.options.length === 0) return value === null
  return value !== null && action.options.includes(value)
}

/**
 * What a press on the HUD asks for, or ``null``.
 *
 * Tabs switch the open section; a press on a command button keeps the same id
 * grammar as the console (``name`` or ``name:value``); a decorative piece, an
 * ellipsis row or a disabled element answers nothing.
 */
export function pressedHud(screen: HudScreen, point: { x: number; y: number }): HudPress | null {
  const element = hudAt(screen, point)
  if (element === null || element.enabled === false) return null
  const id = element.id
  if (id === 'hud:open-cartera') return { kind: 'pane', pane: 'cartera' }
  if (id === 'hud:open-mesa') return { kind: 'pane', pane: 'mesa' }
  if (id.startsWith('tab:')) {
    const pane = PANES.find((candidate) => `tab:${candidate.key}` === id)?.key
    return pane === undefined ? null : { kind: 'pane', pane }
  }
  if (id.startsWith('hud:')) return null
  const at = id.indexOf(':')
  if (at === -1) return { kind: 'command', name: id, value: null }
  return { kind: 'command', name: id.slice(0, at), value: id.slice(at + 1) }
}
