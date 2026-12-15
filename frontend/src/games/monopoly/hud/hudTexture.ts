/**
 * The HUD sheet as one texture, for the orthographic HUD layer of the scene
 * (T3 of ``monopoly-go-look.md``).
 *
 * ``paintHudScreen`` is the half the DOM-less suite pins; this file touches
 * ``document`` and stands in for the headless capture and the person looking at
 * the screen, like every other texture builder in the project.
 */

import { CanvasTexture } from 'three'
import { toTexture } from '../three/canvasTexture'
import { paintHudScreen } from './hudInk'
import { HUD_SCREEN, hudScale } from './hudSurface'
import type { HudScreen } from './hudSurface'

/** Anisotropy the HUD sheet shares with the console and the board. */
const ANISOTROPY = 4

/** The painted HUD as a texture, in the virtual screen's own pixel size. */
export function hudTexture(
  screen: HudScreen,
  frame: { width: number; height: number } = HUD_SCREEN,
): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = frame.width
  canvas.height = frame.height
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('no 2d context for the HUD sheet')
  paintHudScreen(ctx, screen, hudScale(frame))
  return toTexture(canvas, ANISOTROPY)
}
