/**
 * The red MONOPOLY plaque lying on the middle of the board (S5 of
 * ``monopoly-match-look.md``), painted on a canvas so no image ships (S3).
 */

import type { CanvasTexture } from 'three'
import { roundedPath } from '../hud/hudInk'
import { HUD_FONT_STACK, HUD_PALETTE } from '../hud/hudTokens'
import { toTexture } from './canvasTexture'

export const PLAQUE_SIZE = { width: 512, height: 112 }

/** Paint the red plaque with the white wordmark centred. */
export function paintPlaque(ctx: CanvasRenderingContext2D): void {
  const { width, height } = PLAQUE_SIZE
  roundedPath(ctx, { x: 4, y: 4, width: width - 8, height: height - 8 }, 26)
  ctx.fillStyle = HUD_PALETTE.red
  ctx.fill()
  ctx.lineWidth = 8
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()
  ctx.font = `900 ${74}px ${HUD_FONT_STACK}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillText('MONOPOLY', width / 2, height / 2 + 4)
}

/** The plaque as a texture for the board mesh. */
export function plaqueTexture(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = PLAQUE_SIZE.width
  canvas.height = PLAQUE_SIZE.height
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('no 2d context for the plaque')
  paintPlaque(ctx)
  return toTexture(canvas, 4)
}
