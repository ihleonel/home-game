/**
 * The console as one texture: every plate of the model painted into a single
 * canvas (S4 of ``monopoly-full-3d.md``).
 *
 * One atlas and not one mesh per control. The texture is the same box the model's
 * rects are expressed in, so the pointer resolves in texture pixels and there is
 * no second layout to drift from the painted one. Order matters as much as the
 * drawing: ``surfaceAt`` walks the plates backwards, so the atlas paints them
 * forwards and the last plate written is the one the player sees on top.
 *
 * ``paintConsole`` is the half the DOM-less suite can pin. ``consoleTexture``
 * touches ``document`` and is checked by the headless capture and by the person
 * looking at the table, like every other painter in this folder.
 */

import { CanvasTexture } from 'three'
import { CONSOLE_SIZE } from '../console'
import type { ConsoleModel } from '../surface'
import { toTexture } from './canvasTexture'
import { PLATE_PAPER, paintSurface } from './consoleInk'

/** Anisotropy the console shares with the cells, the chips and the dice. */
const ANISOTROPY = 8

/**
 * Paint every plate of a console into one context.
 *
 * The whole canvas is cleared first, not just each plate's rect: a plate may move
 * or disappear between two states of a match, and a repaint must not leave the
 * old one under bare table.
 */
export function paintConsole(
  ctx: CanvasRenderingContext2D,
  model: ConsoleModel,
  size: { width: number; height: number } = CONSOLE_SIZE,
): void {
  ctx.clearRect(0, 0, size.width, size.height)
  // The console is one paper sheet: the gaps between plates are paper too, not
  // transparent texels that the material would show as black.
  ctx.fillStyle = PLATE_PAPER
  ctx.fillRect(0, 0, size.width, size.height)
  for (const surface of model.surfaces) {
    paintSurface(ctx, surface)
  }
}

/**
 * The painted console as a texture, ready for the scene.
 *
 * Not cached: the model changes with every turn of the match, so a cache keyed by
 * content would only hold one entry; the caller owns the texture and disposes it
 * when it stops using it.
 */
export function consoleTexture(
  model: ConsoleModel,
  size: { width: number; height: number } = CONSOLE_SIZE,
): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('no 2d context for the console atlas')
  paintConsole(ctx, model, size)
  return toTexture(canvas, ANISOTROPY)
}
