/**
 * The soft trail a figure leaves behind when it hops cell by cell after a throw.
 *
 * The figure walks in parabolas: every cell it crosses is one arc that rises to
 * ``WALK_HOP`` in the middle and comes back down onto the next cell (``walk.ts``).
 * The trail is that same arc, left floating where the figure flew it, holding for
 * a moment and then fading out -- so the player can read which cells the dice
 * actually moved the piece across, and forget it a second later.
 *
 * Pure and free of ``three``, like ``walk.ts``, so the shape of the trail -- where
 * it starts, how the pieces chain up the arc, when each one reaches full strength
 * and when it is gone -- is pinned by the DOM-less harness instead of judged from
 * a capture. The renderer's only job is to turn each piece into a quad and to
 * keep asking for frames until ``trailSegments`` reports nothing left.
 */

import { cellCenter } from './camera'
import { WALK_HOP, WALK_STEP_MS, type WalkPlan } from './walk'

/** How long a piece of trail stays at full strength before it starts to go. */
export const TRAIL_HOLD_MS = 250

/** How long a piece takes to fade from full strength to nothing, in ms. */
export const TRAIL_FADE_MS = 1500

/** How strong a piece of trail is at its brightest, as an alpha in ``0..1``. */
export const TRAIL_PEAK_ALPHA = 0.8

/** How many pieces one cell's arc is cut into: more pieces, a smoother curve. */
export const TRAIL_SAMPLES = 6

/** A point of the trail. ``lift`` is height above the board's top, in cells. */
export type TrailPoint = { x: number; z: number; lift: number }

/** One straight piece of trail, with the strength it has at this instant. */
export type TrailSegment = { from: TrailPoint; to: TrailPoint; alpha: number }

/**
 * A point part-way along the arc from one cell to the next, at fraction ``u``.
 *
 * The horizontal side is straight and the height is a sine lobe, which is the
 * very same arithmetic ``walkPose`` gives the figure: the trail is where the
 * figure was, not a drawing next to it.
 */
export function hopPoint(from: number, to: number, u: number): TrailPoint {
  const takeOff = cellCenter(from)
  const landing = cellCenter(to)
  return {
    x: takeOff.x + (landing.x - takeOff.x) * u,
    z: takeOff.z + (landing.z - takeOff.z) * u,
    lift: Math.sin(Math.PI * u) * WALK_HOP,
  }
}

/**
 * How strong one piece of a hop is at ``elapsed``, as an alpha in ``0..1``.
 *
 * A piece fills in while the figure flies over it -- half way across, half as
 * strong -- then holds at full strength once it is left behind, and finally goes
 * down in a straight line to nothing. Returned as zero instead of negative when
 * the piece is not part of the trail yet or has already faded.
 */
function pieceAlpha(hop: number, piece: number, elapsed: number): number {
  const opened = hop * WALK_STEP_MS + (piece / TRAIL_SAMPLES) * WALK_STEP_MS
  const crossed = hop * WALK_STEP_MS + ((piece + 1) / TRAIL_SAMPLES) * WALK_STEP_MS
  if (elapsed <= opened) return 0
  if (elapsed < crossed) {
    return TRAIL_PEAK_ALPHA * ((elapsed - opened) / (crossed - opened))
  }
  const age = elapsed - crossed
  if (age <= TRAIL_HOLD_MS) return TRAIL_PEAK_ALPHA
  const fade = age - TRAIL_HOLD_MS
  if (fade >= TRAIL_FADE_MS) return 0
  return TRAIL_PEAK_ALPHA * (1 - fade / TRAIL_FADE_MS)
}

/**
 * The trail one figure leaves at ``elapsedMs`` into its walk, in the order it
 * was flown: from the oldest piece still visible to the newest.
 *
 * A move that is not a walk leaves no trail at all. Jail, a card, a piece pushed
 * back: those are one jump to a place, and the figure never stood on the cells in
 * between, so painting a trail across them would be a lie about what happened.
 *
 * Negative elapsed is treated as the start of the walk, the same wait ``walkPose``
 * gives while the dice are still falling.
 */
export function trailSegments(
  plan: WalkPlan,
  start: number,
  elapsedMs: number,
): TrailSegment[] {
  if (plan.kind !== 'walk') return []
  const elapsed = Math.max(0, elapsedMs)
  const segments: TrailSegment[] = []
  for (let hop = 0; hop < plan.steps; hop += 1) {
    const fromCell = hop === 0 ? start : plan.cells[hop - 1]
    const toCell = plan.cells[hop]
    for (let piece = 0; piece < TRAIL_SAMPLES; piece += 1) {
      const alpha = pieceAlpha(hop, piece, elapsed)
      if (alpha <= 0) continue
      segments.push({
        from: hopPoint(fromCell, toCell, piece / TRAIL_SAMPLES),
        to: hopPoint(fromCell, toCell, (piece + 1) / TRAIL_SAMPLES),
        alpha,
      })
    }
  }
  return segments
}

/**
 * How long a move's trail lives, from the moment its walk starts, in ms.
 *
 * An empty ``trailSegments`` is ambiguous on its own: it is also what the trail
 * shows while the dice are still falling and on the first instant of the first
 * hop, before anything is drawn. Only the end of this lifetime means the trail is
 * over, so the renderer asks this instead of inferring it from an empty list and
 * releases the seat only once ``elapsed`` reaches it.
 *
 * A jump leaves no trail, so its lifetime is zero from the start.
 */
export function trailLifeMs(plan: WalkPlan): number {
  if (plan.kind === 'jump') return 0
  return plan.steps * WALK_STEP_MS + TRAIL_HOLD_MS + TRAIL_FADE_MS
}
