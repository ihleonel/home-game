import { describe, expect, it } from 'vitest'
import { WALK_HOP, WALK_MAX_STEPS, WALK_STEP_MS, walkPlan } from './walk'
import { TRAIL_SAMPLES, trailSegments } from './trail'
import type { TrailSegment } from './trail'
import {
  TRAIL_RIBBON_VERTICES,
  TRAIL_WIDTH,
  writeTrailRibbon,
  trailRibbonIndices,
} from './trailRibbon'

/** Six vertices of room for every piece of trail: two triangles, three lanes. */
function pool() {
  return {
    positions: new Float32Array(TRAIL_RIBBON_VERTICES * 3),
    colors: new Float32Array(TRAIL_RIBBON_VERTICES * 4),
  }
}

/** One vertex out of the flat position buffer, so the test reads like the ribbon. */
function vertexAt(positions: Float32Array, index: number) {
  return {
    x: positions[index * 3],
    y: positions[index * 3 + 1],
    z: positions[index * 3 + 2],
  }
}

/** One vertex's RGBA out of the flat colour buffer. */
function colourAt(colors: Float32Array, index: number) {
  return [
    colors[index * 4],
    colors[index * 4 + 1],
    colors[index * 4 + 2],
    colors[index * 4 + 3],
  ]
}

function expectVertexAt(
  positions: Float32Array,
  index: number,
  x: number,
  y: number,
  z: number,
) {
  const vertex = vertexAt(positions, index)
  expect(vertex.x).toBeCloseTo(x)
  expect(vertex.y).toBeCloseTo(y)
  expect(vertex.z).toBeCloseTo(z)
}

describe('the ribbon that draws a trail', () => {
  // The camera's right vector as the board sees it: unit length, and deliberately
  // NOT the way the piece was travelling, so a ribbon built across the path would
  // fail here instead of reading as if it faced the camera.
  const right = { x: 0.6, y: 0, z: 0.8 }
  const half = TRAIL_WIDTH / 2
  const piece: TrailSegment = {
    from: { x: 1, z: 2, lift: 0 },
    to: { x: 1.5, z: 2, lift: 0.1 },
    alpha: 0.25,
  }

  it('writes six vertices for every piece of trail', () => {
    const { positions, colors } = pool()
    const plan = walkPlan(7, 10)
    if (plan === null) throw new Error('the walk from 7 to 10 has to exist')
    const segments = trailSegments(plan, 7, WALK_STEP_MS)
    const written = writeTrailRibbon(segments, right, 3, [1, 1, 1], positions, colors)
    expect(written).toBe(segments.length * 6)
    expect(written).toBe(TRAIL_SAMPLES * 6)
  })

  it('spreads along the camera right vector, which is what keeps it visible', () => {
    const { positions, colors } = pool()
    writeTrailRibbon([piece], right, 3, [1, 1, 1], positions, colors)
    // The take-off end: one lane to each side of the arc's point and one in the
    // middle, both offsets along `right` and not across the path.
    expectVertexAt(positions, 0, 1 - right.x * half, 3, 2 - right.z * half)
    expectVertexAt(positions, 1, 1, 3, 2)
    expectVertexAt(positions, 2, 1 + right.x * half, 3, 2 + right.z * half)
    // And the landing end the same way, lifted by the height the trail carries.
    expectVertexAt(positions, 3, 1.5 - right.x * half, 3.1, 2 - right.z * half)
    expectVertexAt(positions, 4, 1.5, 3.1, 2)
    expectVertexAt(positions, 5, 1.5 + right.x * half, 3.1, 2 + right.z * half)
  })

  it('carries the height of the arc it was flown along', () => {
    const { positions, colors } = pool()
    const plan = walkPlan(0, 1)
    if (plan === null) throw new Error('the walk from 0 to 1 has to exist')
    const segments = trailSegments(plan, 0, WALK_STEP_MS)
    const baseY = 0.045
    writeTrailRibbon(segments, right, baseY, [1, 1, 1], positions, colors)
    // The middle piece of the hop starts exactly at its top.
    const middle = Math.floor(TRAIL_SAMPLES / 2)
    expect(segments[middle].from.lift).toBeCloseTo(WALK_HOP)
    expect(vertexAt(positions, middle * 6 + 1).y).toBeCloseTo(baseY + WALK_HOP)
  })

  it('fades to nothing on both edges instead of drawing a hard stripe', () => {
    const { positions, colors } = pool()
    const rgb = [0.2, 0.4, 0.6] as const
    writeTrailRibbon([piece], right, 3, rgb, positions, colors)
    // Both ends of the piece: the outer lanes carry no alpha, the middle lane
    // carries the strength the trail has at this instant.
    for (const base of [0, 3]) {
      const left = colourAt(colors, base)
      const middle = colourAt(colors, base + 1)
      const edge = colourAt(colors, base + 2)
      expect(left[3]).toBe(0)
      expect(edge[3]).toBe(0)
      expect(middle[3]).toBeCloseTo(piece.alpha)
      for (const lane of [left, middle, edge]) {
        expect(lane[0]).toBeCloseTo(rgb[0])
        expect(lane[1]).toBeCloseTo(rgb[1])
        expect(lane[2]).toBeCloseTo(rgb[2])
      }
    }
  })

  it('writes nothing at all when there is no trail to show', () => {
    const { positions, colors } = pool()
    expect(writeTrailRibbon([], right, 3, [1, 1, 1], positions, colors)).toBe(0)
  })

  it('fills the whole pool for the longest throw without overrunning it', () => {
    const { positions, colors } = pool()
    const longest = Array.from({ length: TRAIL_RIBBON_VERTICES / 6 }, () => piece)
    const written = writeTrailRibbon(longest, right, 3, [1, 1, 1], positions, colors)
    expect(written).toBe(TRAIL_RIBBON_VERTICES)
    const plan = walkPlan(0, WALK_MAX_STEPS)
    if (plan === null) throw new Error('the longest throw has to exist')
    expect(TRAIL_RIBBON_VERTICES / 6).toBe(TRAIL_SAMPLES * WALK_MAX_STEPS)
  })

  it('wires each piece into two triangles using only its own vertices', () => {
    const indices = trailRibbonIndices()
    // Left lane quad, then middle-to-right quad, for one piece of ribbon.
    expect(Array.from(indices.slice(0, 12))).toEqual([0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5])
    // The next piece starts its own six vertices instead of reusing them: each
    // piece fades on its own, so they cannot share a lane.
    expect(Array.from(indices.slice(12, 24))).toEqual([6, 9, 7, 7, 9, 10, 7, 10, 8, 8, 10, 11])
    expect(Math.max(...indices)).toBe(TRAIL_RIBBON_VERTICES - 1)
  })
})
