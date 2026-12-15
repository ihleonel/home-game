/**
 * The modal the match is waiting for, translated from the plate models into
 * HUD elements (T13 of ``monopoly-go-look.md``): the drawn card wins, then the
 * open auction, then the trade form when the player opened it.
 *
 * No dialog decides content of its own: it reads the same pure models the
 * plates used (``buildCard``, ``buildAuction``, ``buildTrade``), so its lines,
 * rows and enabled states cannot drift from the console's (S4).
 */

import type { MatchState } from '../../registry'
import { buildAuction, buildCard } from '../elevated'
import { buildTrade } from '../trade'
import type { MonopolyTradeDraft } from '../trade'
import type { MonopolyView } from '../view'
import { HUD_PALETTE } from './hudTokens'
import { HUD_SCREEN, hudAt } from './hudSurface'
import type { HudElement, HudScreen } from './hudSurface'

export type HudDialogInput = {
  match: MatchState<MonopolyView>
  trade: MonopolyTradeDraft
  tradeOpen: boolean
  busy: boolean
  frame?: { width: number; height: number }
}

const ROW_HEIGHT = 64
const ROW_GAP = 10
const LINE_STEP = 46
const PANEL_TOP = 96

/** The modal as a HUD screen over a dim veil, or ``null`` when nothing asks. */
export function buildHudDialog(input: HudDialogInput): HudScreen | null {
  const frame = input.frame ?? HUD_SCREEN
  const source =
    buildCard(input.match, input.busy) ??
    buildAuction(input.match, input.busy) ??
    (input.tradeOpen ? buildTrade(input.match, input.trade, input.busy) : null)
  if (source === null) return null
  const plate = source.surfaces[0]
  const lines = plate.lines.map((line) => line.text)
  const width = Math.min(840, frame.width - 120)
  const height = PANEL_TOP + lines.length * LINE_STEP + plate.actions.length * (ROW_HEIGHT + ROW_GAP) + 12
  const x = (frame.width - width) / 2
  const y = Math.max(24, (frame.height - height) / 2)
  const elements: HudElement[] = [
    {
      id: 'hud:dialog-veil',
      kind: 'panel',
      rect: { x: 0, y: 0, width: frame.width, height: frame.height },
      fill: HUD_PALETTE.shadow,
    },
    {
      id: 'hud:dialog',
      kind: 'panel',
      rect: { x, y, width, height },
      lines,
      fill: HUD_PALETTE.panel,
    },
  ]
  plate.actions.forEach((action, index) => {
    elements.push({
      id: action.id,
      kind: 'button',
      rect: {
        x: x + 32,
        y: y + 72 + lines.length * LINE_STEP + index * (ROW_HEIGHT + ROW_GAP),
        width: width - 64,
        height: ROW_HEIGHT,
      },
      text: action.label,
      role: 'body',
      fill: HUD_PALETTE.paper,
      enabled: action.enabled,
    })
  })
  return { elements }
}

/** The action id under a press on the modal, or ``null`` for its veil, panel or bare screen. */
export function dialogPress(dialog: HudScreen, point: { x: number; y: number }): string | null {
  const element = hudAt(dialog, point)
  if (element === null || element.enabled === false) return null
  if (element.kind !== 'button') return null
  return element.id
}
