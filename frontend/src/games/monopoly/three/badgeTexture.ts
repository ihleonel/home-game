/**
 * The "TU PIEZA" badge that floats over the viewer's own token (T7 of
 * ``monopoly-go-look.md``), painted on a canvas so no image ships (S3).
 */

import type { CanvasTexture } from 'three'
import { paintHudText, roundedPath } from '../hud/hudInk'
import { HUD_PALETTE } from '../hud/hudTokens'
import { toTexture } from './canvasTexture'

/** Paint the pill badge with its label centred. */
export function paintBadge(ctx: CanvasRenderingContext2D, label: string): void {
  roundedPath(ctx, { x: 8, y: 8, width: 240, height: 80 }, 40)
  ctx.fillStyle = HUD_PALETTE.gold
  ctx.fill()
  ctx.lineWidth = 7
  ctx.strokeStyle = HUD_PALETTE.ink
  ctx.stroke()
  paintHudText(ctx, label, 'body', { x: 128, y: 50 })
}

const cache = new Map<string, CanvasTexture>()

/** The badge as a reusable texture, built once per label. */
export function badgeTexture(label: string): CanvasTexture {
  const kept = cache.get(label)
  if (kept !== undefined) return kept
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('no 2d context for the badge')
  paintBadge(ctx, label)
  const texture = toTexture(canvas, 4)
  cache.set(label, texture)
  return texture
}
