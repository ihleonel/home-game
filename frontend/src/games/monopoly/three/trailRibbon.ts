/**
 * The geometry of the trail a figure leaves behind, as flat vertex buffers.
 *
 * ``trail.ts`` says where the trail is: a list of straight pieces, each with the
 * strength it has at this instant. This file turns those pieces into a ribbon
 * the renderer can draw. Each piece becomes two quads of three lanes: a centre
 * lane at full strength and an outer lane on either side that carries no alpha,
 * so the ribbon melts into the board on both edges instead of ending in a hard
 * stripe.
 *
 * The lanes run along the camera's right vector, not along the path. A ribbon
 * laid across the direction of travel stays readable from the camera's point of
 * view; one laid along the path would turn edge-on and vanish when the figure
 * walks toward or away from the viewer.
 *
 * Pure and free of ``three``, like ``trail.ts``, so the layout of the vertices
 * and the colours is pinned by the DOM-less harness. The buffers are preallocated
 * by the caller at the size of the longest possible throw, so nothing here
 * allocates per frame.
 */

import { WALK_MAX_STEPS } from './walk'
import { TRAIL_SAMPLES, type TrailPoint, type TrailSegment } from './trail'

/** How wide the ribbon is, in cells: the full width from one outer lane to the other. */
export const TRAIL_WIDTH = 0.16

/** The most pieces the trail can hold: every sample of every cell of the longest throw. */
export const TRAIL_MAX_SEGMENTS = WALK_MAX_STEPS * TRAIL_SAMPLES

/** Six vertices per piece: two quads of three lanes each, one shared edge apart. */
export const TRAIL_RIBBON_VERTICES = TRAIL_MAX_SEGMENTS * 6

/** A position on the board, as the camera's right vector is given. */
type Vector3 = { x: number; y: number; z: number }

/**
 * Writes one end of a piece -- its left lane, centre and right lane -- into the
 * buffers starting at vertex ``base``.
 *
 * Only the centre lane carries the trail's strength; the outer lanes are fully
 * transparent, which is what makes the edges fade out.
 */
function writeEnd(
  point: TrailPoint,
  right: Vector3,
  baseY: number,
  rgb: readonly [number, number, number],
  alpha: number,
  base: number,
  positions: Float32Array,
  colors: Float32Array,
): void {
  const half = TRAIL_WIDTH / 2
  const lanes = [-half, 0, half] as const
  for (let lane = 0; lane < lanes.length; lane += 1) {
    const offset = lanes[lane]
    const vertex = base + lane
    positions[vertex * 3] = point.x + right.x * offset
    positions[vertex * 3 + 1] = baseY + point.lift + right.y * offset
    positions[vertex * 3 + 2] = point.z + right.z * offset
    colors[vertex * 4] = rgb[0]
    colors[vertex * 4 + 1] = rgb[1]
    colors[vertex * 4 + 2] = rgb[2]
    colors[vertex * 4 + 3] = lane === 1 ? alpha : 0
  }
}

/**
 * Writes the ribbon for the trail's pieces into ``positions`` and ``colors``.
 *
 * Each piece takes six consecutive vertices: the take-off end (left, centre,
 * right) followed by the landing end (left, centre, right). Returns how many
 * vertices were written, so the caller draws exactly that many and no stale
 * vertices from an earlier, longer trail.
 */
export function writeTrailRibbon(
  segments: readonly TrailSegment[],
  right: Vector3,
  baseY: number,
  rgb: readonly [number, number, number],
  positions: Float32Array,
  colors: Float32Array,
): number {
  for (let s = 0; s < segments.length; s += 1) {
    const segment = segments[s]
    const base = s * 6
    writeEnd(segment.from, right, baseY, rgb, segment.alpha, base, positions, colors)
    writeEnd(segment.to, right, baseY, rgb, segment.alpha, base + 3, positions, colors)
  }
  return segments.length * 6
}

/**
 * The triangle indices for the whole pool of ribbon pieces.
 *
 * Each piece is two quads, each quad two triangles: the left lane to the centre,
 * then the centre to the right. The indices stay inside their own six vertices,
 * so no piece shares a lane with its neighbour and each one fades on its own.
 */
export function trailRibbonIndices(): Uint16Array {
  const indices = new Uint16Array(TRAIL_MAX_SEGMENTS * 12)
  for (let s = 0; s < TRAIL_MAX_SEGMENTS; s += 1) {
    const base = s * 6
    indices.set(
      [
        base + 0, base + 3, base + 1,
        base + 1, base + 3, base + 4,
        base + 1, base + 4, base + 2,
        base + 2, base + 4, base + 5,
      ],
      s * 12,
    )
  }
  return indices
}
