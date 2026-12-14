/**
 * A press on the console's plate, from the scene's coordinates to the model's.
 *
 * ``surfaceAt`` already decides which plate wins a point and the atlas paints in
 * the order that rule expects. What is missing is the bridge: three reports the
 * press as ``uv`` in 0..1 with ``v`` counted **from the bottom**, while the canvas
 * and the model count ``y`` **from the top**. Get that flip wrong and every plate
 * answers a press from its mirror image -- a bug no renderer catches, because the
 * picture is right and only the hit is wrong.
 *
 * The point is not rounded. A plate owns ``[x, x + width)``, so the far edge of
 * the texture belongs to nobody: rounding it down to the last pixel would hand it
 * to the plate that ends there.
 */

import { CONSOLE_SIZE } from '../console'
import { surfaceAt } from '../surface'
import type { ConsoleModel, Surface, SurfacePoint } from '../surface'

/** A point on the plate in ``uv``, as three reports it: 0..1, ``v`` from the bottom. */
export type UvPoint = { x: number; y: number }

/** The texture size a plate is painted at. */
type TextureSize = { width: number; height: number }

/** The texture point under a ``uv`` point, in the canvas' own top-left origin. */
export function texturePoint(uv: UvPoint, size: TextureSize = CONSOLE_SIZE): SurfacePoint {
  return { x: uv.x * size.width, y: (1 - uv.y) * size.height }
}

/**
 * The plate a press lands on, or ``null`` over bare table.
 *
 * The whole rule -- paint order, half-open bounds, the last plate on top -- is
 * ``surfaceAt``'s; this only feeds it the press. Kept separate so the flip has one
 * place to be wrong in, and a suite that can fail.
 */
export function surfaceAtUv(
  model: ConsoleModel,
  uv: UvPoint,
  size: TextureSize = CONSOLE_SIZE,
): Surface | null {
  return surfaceAt(model, texturePoint(uv, size))
}
