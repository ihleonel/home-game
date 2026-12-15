/**
 * The HUD as pure data: every element the screen prints, in paint order (T2 of
 * ``monopoly-go-look.md``).
 *
 * Coordinates live in a virtual screen (1080x1920): the painter draws in that
 * frame, the scene layer scales it to the canvas and the pointer layer maps the
 * other way round. Like the console's ``Surface``, boundaries are half-open and
 * the last element written is the one the player sees and hits (S4).
 */

import type { HudTextRole } from './hudTokens'

/** The virtual screen every HUD element is laid out in. */
export const HUD_SCREEN = { width: 1080, height: 1920 }

/** A box in virtual-screen pixels; boundaries are half-open. */
export type HudRect = { x: number; y: number; width: number; height: number }

/** The icons the painter knows how to draw with paths. */
export type HudIcon =
  | 'coin'
  | 'dice'
  | 'board'
  | 'wallet'
  | 'table'
  | 'build'
  | 'cards'
  | 'shop'
  | 'quests'
  | 'close'

export type HudElementKind = 'panel' | 'button' | 'bar' | 'bubble' | 'icon' | 'badge'

/** One element of the HUD: where it sits, what it says and how it is lit. */
export type HudElement = {
  id: string
  kind: HudElementKind
  rect: HudRect
  /** The visible text; the painter draws it in the given role. */
  text?: string
  /** The icon the painter draws with paths, when the element carries one. */
  icon?: HudIcon
  /** The piece's fill ink; highlight, outline and shadow are the painter's. */
  fill?: string
  /** Pressable and lit; an unset or false value greys the piece and ignores the pointer. */
  enabled?: boolean
  /** Marked as the open tab or the chosen option. */
  active?: boolean
  /** The accessible name the mirror announces for this element. */
  label?: string
  /** The face the painter draws the text with. */
  role?: HudTextRole
}

/** Everything the HUD shows in one state of the screen. */
export type HudScreen = { elements: HudElement[] }

function holds(rect: HudRect, point: { x: number; y: number }): boolean {
  return (
    point.x >= rect.x &&
    point.x < rect.x + rect.width &&
    point.y >= rect.y &&
    point.y < rect.y + rect.height
  )
}

/**
 * The element under a point of the virtual screen, or ``null`` over bare screen.
 *
 * The walk goes backwards for the same reason ``surfaceAt`` does: later elements
 * are painted on top, so they are the ones that take the press.
 */
export function hudAt(screen: HudScreen, point: { x: number; y: number }): HudElement | null {
  for (let index = screen.elements.length - 1; index >= 0; index -= 1) {
    const element = screen.elements[index]
    if (holds(element.rect, point)) return element
  }
  return null
}

/** A pointer in the drawn canvas, mapped into the virtual screen. */
export function hudPoint(
  point: { x: number; y: number },
  canvas: { width: number; height: number },
): { x: number; y: number } {
  const width = canvas.width === 0 ? HUD_SCREEN.width : canvas.width
  const height = canvas.height === 0 ? HUD_SCREEN.height : canvas.height
  return { x: (point.x * HUD_SCREEN.width) / width, y: (point.y * HUD_SCREEN.height) / height }
}
