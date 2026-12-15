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
import { sectionSurface } from '../console'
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
    rect: { x: pad + 20 * s, y: pad + 20 * s, width: 120 * s, height: 100 * s },
    text: ownerName === null ? 'ESP' : initialOf(ownerName),
    label: ownerName ?? 'Espectador',
    fill: tone,
    role: 'value',
  })
  if (own !== null) {
    elements.push({
      id: 'hud:cash',
      kind: 'bar',
      rect: { x: pad + 160 * s, y: pad + 28 * s, width: 560 * s, height: 84 * s },
      text: formatMoney(input.cash ?? own.cash),
      role: 'value',
      fill: HUD_PALETTE.red,
      icon: 'coin',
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
    const turnText =
      view.turn === null
        ? 'Sin turno'
        : view.turn === view.you
          ? '¡Tu turno! · Tirá los dados'
          : `Turno de ${seatName(match, view.turn)}`
    elements.push({
      id: 'hud:turn',
      kind: 'bubble',
      rect: { x: 120 * s, y: pad + 164 * s, width: frame.width - 240 * s, height: 150 * s },
      text: turnText,
      role: 'body',
      fill: HUD_PALETTE.panel,
    })
  }

  if (pane !== 'tablero') {
    const plate = sectionSurface(match, pane)
    const lines = plate?.lines.map((line) => line.text) ?? []
    // The overlay owns the middle of the screen: the bubble and the action
    // buttons step aside so nothing covers the panel.
    elements.push({
      id: 'hud:pane',
      kind: 'panel',
      rect: {
        x: 60 * s,
        y: 180 * s,
        width: frame.width - 120 * s,
        height: (96 + lines.length * 48 + 12) * s,
      },
      lines,
      fill: HUD_PALETTE.panel,
    })
  }

  const commands = offeredCommands(view, busy)
  const primary =
    commands.find((command) => command.id === 'roll') ??
    commands.find((command) => !command.id.includes(':'))
  const rest = commands.filter((command) => command !== primary)

  const tabsY = frame.height - pad - 150 * s
  const rollWidth = 360 * s
  const rollHeight = 200 * s
  const rollY = tabsY - 16 * s - rollHeight
  const primaryRect = { x: (frame.width - rollWidth) / 2, y: rollY, width: rollWidth, height: rollHeight }
  if (pane === 'tablero') {
    elements.push(
      primary === undefined
        ? {
            id: 'noop',
            kind: 'button',
            rect: primaryRect,
            text: 'Esperá tu turno',
            role: 'body',
            fill: HUD_PALETTE.gold,
            enabled: false,
            icon: 'dice',
          }
        : {
            id: primary.id,
            kind: 'button',
            rect: primaryRect,
            text: primary.label,
            role: 'body',
            fill: HUD_PALETTE.gold,
            enabled: primary.enabled,
            icon: 'dice',
          },
    )
  }

  const slots: (Command | { id: string; label: string; enabled: boolean })[] =
    rest.length > 3 ? [...rest.slice(0, 3), { id: 'hud:more', label: '…', enabled: false }] : rest
  if (pane === 'tablero' && slots.length > 0) {
    const slotWidth = 240 * s
    const gap = 16 * s
    const total = slots.length * slotWidth + (slots.length - 1) * gap
    const startX = (frame.width - total) / 2
    slots.forEach((slot, index) => {
      elements.push({
        id: slot.id,
        kind: 'button',
        rect: {
          x: startX + index * (slotWidth + gap),
          y: rollY - 126 * s,
          width: slotWidth,
          height: 110 * s,
        },
        text: slot.label,
        role: 'body',
        fill: HUD_PALETTE.paper,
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
  if (id.startsWith('tab:')) {
    const pane = PANES.find((candidate) => `tab:${candidate.key}` === id)?.key
    return pane === undefined ? null : { kind: 'pane', pane }
  }
  if (id.startsWith('hud:')) return null
  const at = id.indexOf(':')
  if (at === -1) return { kind: 'command', name: id, value: null }
  return { kind: 'command', name: id.slice(0, at), value: id.slice(at + 1) }
}
