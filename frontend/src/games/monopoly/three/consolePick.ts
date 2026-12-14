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
import { PANES } from '../panes'
import { TRADE_SIZE } from '../trade'
import type { TradePress } from '../trade'
import type { MonopolyPane } from '../panes'
import { actionAt, surfaceAt } from '../surface'
import type { ConsoleModel, Surface, SurfaceAction, SurfacePoint } from '../surface'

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

/**
 * The view a press on the printed tabs opens, or ``null`` when it opens none.
 *
 * The tabs plate carries the pane keys as action ids and the open view is
 * disabled, so the press resolves to no change on the active tab, on a button
 * that is not a view and over bare table. One rule for the scene and the DOM
 * strip to share (S5).
 */
export function pressedPane(model: ConsoleModel, uv: UvPoint): MonopolyPane | null {
  const hit = actionAtUv(model, uv)
  if (hit === null || !hit.action.enabled) return null
  return PANES.find((pane) => pane.key === hit.action.id)?.key ?? null
}

/** The action a press lands on, with its plate, or ``null`` over bare table. */
export function actionAtUv(
  model: ConsoleModel,
  uv: UvPoint,
  size: TextureSize = CONSOLE_SIZE,
): { surface: Surface; action: SurfaceAction } | null {
  return actionAt(model, texturePoint(uv, size))
}

/**
 * The action a press on the actions plate submits, or ``null`` when it submits
 * none (S1, T12).
 *
 * A disabled row is printed but dead, and only the actions plate carries
 * submissions: the tabs band answers through ``pressedPane``. The id encodes
 * the value after the first colon, so a valueless action carries ``null``.
 */
export function pressedAction(
  model: ConsoleModel,
  uv: UvPoint,
): { name: string; value: string | null } | null {
  const hit = actionAtUv(model, uv)
  if (hit === null || !hit.action.enabled || hit.surface.id !== 'actions') return null
  const at = hit.action.id.indexOf(':')
  if (at === -1) return { name: hit.action.id, value: null }
  return { name: hit.action.id.slice(0, at), value: hit.action.id.slice(at + 1) }
}

/**
 * What a press on the elevated trade plate asks for, or ``null`` when it asks
 * for nothing (S3, T13). Same uv bridge as the console, with the trade plate's
 * own texture size; a disabled row stays dead.
 */
export function pressedTrade(
  model: ConsoleModel,
  uv: UvPoint,
  size: TextureSize = TRADE_SIZE,
): TradePress | null {
  const hit = actionAtUv(model, uv, size)
  if (hit === null || !hit.action.enabled) return null
  const id = hit.action.id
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

/**
 * The server command a press on an elevated plate submits, or ``null`` (T14).
 *
 * Same id grammar as the actions plate -- ``name`` or ``name:value`` -- with
 * the plate's own texture size, and a disabled row stays dead.
 */
export function pressedCommand(
  model: ConsoleModel,
  uv: UvPoint,
  size: TextureSize = CONSOLE_SIZE,
): { name: string; value: string | null } | null {
  const hit = actionAtUv(model, uv, size)
  if (hit === null || !hit.action.enabled) return null
  const at = hit.action.id.indexOf(':')
  if (at === -1) return { name: hit.action.id, value: null }
  return { name: hit.action.id.slice(0, at), value: hit.action.id.slice(at + 1) }
}
