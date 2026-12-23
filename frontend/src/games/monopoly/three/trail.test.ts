import { describe, expect, it } from 'vitest'
import { cellCenter } from './camera'
import { WALK_HOP, WALK_MAX_STEPS, WALK_STEP_MS, walkPlan } from './walk'
import {
  TRAIL_FADE_MS,
  TRAIL_HOLD_MS,
  TRAIL_PEAK_ALPHA,
  TRAIL_SAMPLES,
  hopPoint,
  trailLifeMs,
  trailSegments,
} from './trail'

/** The walk a throw between two cells asks for, or a failure if there is none. */
function walk(from: number, to: number) {
  const plan = walkPlan(from, to)
  if (plan === null || plan.kind !== 'walk') {
    throw new Error(`the walk from ${from} to ${to} has to exist`)
  }
  return plan
}

/** Compares two trail points by value, tolerating the rounding of the arc. */
function expectSamePoint(actual: { x: number; z: number; lift: number }, expected: typeof actual) {
  expect(actual.x).toBeCloseTo(expected.x)
  expect(actual.z).toBeCloseTo(expected.z)
  expect(actual.lift).toBeCloseTo(expected.lift)
}

describe('the trail a figure leaves when it hops', () => {
  it('is not left at all by a move that is not a walk', () => {
    // Jail, a card, a piece pushed back: one jump, and the figure never stood on
    // the cells in between, so painting them would be a lie about what happened.
    const jump = { kind: 'jump' as const, to: 10 }
    expect(trailSegments(jump, 30, 0)).toEqual([])
    expect(trailSegments(jump, 30, WALK_STEP_MS)).toEqual([])
    expect(trailSegments(jump, 30, 5000)).toEqual([])
  })

  it('has not started before the figure steps off its first cell', () => {
    expect(trailSegments(walk(7, 10), 7, 0)).toEqual([])
    // The walk is asked where the figure is while the dice are still falling:
    // negative elapsed is the same wait, not a trail already fading backwards.
    expect(trailSegments(walk(7, 10), 7, -400)).toEqual([])
  })

  it('covers the arc the figure flew, not a line flat on the board', () => {
    const segments = trailSegments(walk(7, 10), 7, WALK_STEP_MS)
    expect(segments).toHaveLength(TRAIL_SAMPLES)
    // Each piece runs from one sampled point of the hop to the next, so the trail
    // is the parabola the figure flew.
    for (let piece = 0; piece < TRAIL_SAMPLES; piece += 1) {
      expect(segments[piece].from).toEqual(hopPoint(7, 8, piece / TRAIL_SAMPLES))
      expect(segments[piece].to).toEqual(hopPoint(7, 8, (piece + 1) / TRAIL_SAMPLES))
    }
    // The middle of the hop is the top of the arc: the trail floats over the cells
    // instead of being painted on them, which is what the request asked for.
    expect(hopPoint(7, 8, 0.5).lift).toBeCloseTo(WALK_HOP)
    expect(segments[Math.floor(TRAIL_SAMPLES / 2)].from.lift).toBeGreaterThan(0)
    // And both ends touch the board, where the figure took off and where it lands.
    expect(hopPoint(7, 8, 0).lift).toBeCloseTo(0)
    expect(hopPoint(7, 8, 1).lift).toBeCloseTo(0)
  })

  it('grows one piece at a time as the figure crosses the arc', () => {
    const plan = walk(7, 10)
    // Half way through the first hop only the half of the arc already flown is lit.
    expect(trailSegments(plan, 7, WALK_STEP_MS / 2)).toHaveLength(TRAIL_SAMPLES / 2)
    expect(trailSegments(plan, 7, WALK_STEP_MS)).toHaveLength(TRAIL_SAMPLES)
    // Two hops in, the first hop is still there behind the second.
    expect(trailSegments(plan, 7, 2 * WALK_STEP_MS)).toHaveLength(2 * TRAIL_SAMPLES)
  })

  it('joins its pieces end to end, hop after hop', () => {
    const segments = trailSegments(walk(7, 10), 7, 2 * WALK_STEP_MS)
    for (let piece = 1; piece < segments.length; piece += 1) {
      expectSamePoint(segments[piece].from, segments[piece - 1].to)
    }
  })

  it('fills in while the figure flies over a piece, holds, then fades out', () => {
    const plan = walk(0, 1)
    // The figure crosses piece `2` between a third and half of the hop: half way
    // across it, that piece is half as strong as it will get.
    const crossing = ((1 / 3 + 1 / 2) / 2) * WALK_STEP_MS
    expect(trailSegments(plan, 0, crossing)[2].alpha).toBeCloseTo(TRAIL_PEAK_ALPHA / 2)

    // Once left behind, the first piece holds at full strength...
    const left = WALK_STEP_MS / TRAIL_SAMPLES
    expect(trailSegments(plan, 0, left + TRAIL_HOLD_MS)[0].alpha).toBeCloseTo(TRAIL_PEAK_ALPHA)
    // ...then spends the fade going down in a straight line...
    expect(
      trailSegments(plan, 0, left + TRAIL_HOLD_MS + TRAIL_FADE_MS / 2)[0].alpha,
    ).toBeCloseTo(TRAIL_PEAK_ALPHA / 2)
    // ...and is not part of the trail any more once the fade is over, while the
    // pieces the figure left later are still there.
    const afterFade = trailSegments(plan, 0, left + TRAIL_HOLD_MS + TRAIL_FADE_MS + 1)
    expect(afterFade).toHaveLength(TRAIL_SAMPLES - 1)
  })

  it('keeps fading after the figure has landed, then leaves the board clean', () => {
    const plan = walk(0, 1)
    expect(trailSegments(plan, 0, WALK_STEP_MS + TRAIL_HOLD_MS).length).toBeGreaterThan(0)
    // The scene repaints on demand, so the caller needs a moment where the trail
    // reports nothing left: that is when it can stop asking for frames.
    expect(
      trailSegments(plan, 0, WALK_STEP_MS + TRAIL_HOLD_MS + TRAIL_FADE_MS + 1),
    ).toEqual([])
  })

  it('follows the circuit across GO', () => {
    const segments = trailSegments(walk(39, 0), 39, WALK_STEP_MS)
    const takeOff = cellCenter(39)
    const landing = cellCenter(0)
    expect(segments[0].from.x).toBeCloseTo(takeOff.x)
    expect(segments[0].from.z).toBeCloseTo(takeOff.z)
    expect(segments[TRAIL_SAMPLES - 1].to.x).toBeCloseTo(landing.x)
    expect(segments[TRAIL_SAMPLES - 1].to.z).toBeCloseTo(landing.z)
  })

  it('never leaves more pieces than the walk crossed, and clears them all', () => {
    const plan = walk(0, WALK_MAX_STEPS)
    const total = plan.steps * WALK_STEP_MS
    const life = TRAIL_HOLD_MS + TRAIL_FADE_MS
    // No instant of the longest throw can hold more pieces than it crossed.
    for (let at = 0; at <= total + life; at += 50) {
      expect(trailSegments(plan, 0, at).length).toBeLessThanOrEqual(plan.steps * TRAIL_SAMPLES)
    }
    // Early on, with nothing faded yet, the trail is exactly the arc already flown.
    expect(trailSegments(plan, 0, WALK_STEP_MS)).toHaveLength(TRAIL_SAMPLES)
    // The longest walk outlasts the first pieces: by the time it lands, the oldest
    // hop has already gone, which is the fade doing what it was asked to do.
    expect(trailSegments(plan, 0, total).length).toBeLessThan(plan.steps * TRAIL_SAMPLES)
    // And once the last piece's fade is over, the board is clean even after it.
    expect(trailSegments(plan, 0, total + life + 1)).toEqual([])
  })

  it('knows how long its trail lasts, and that a jump has none', () => {
    expect(trailLifeMs({ kind: 'jump', to: 10 })).toBe(0)
    expect(trailLifeMs(walk(0, 1))).toBe(WALK_STEP_MS + TRAIL_HOLD_MS + TRAIL_FADE_MS)
    const longest = walk(0, WALK_MAX_STEPS)
    expect(trailLifeMs(longest)).toBe(
      longest.steps * WALK_STEP_MS + TRAIL_HOLD_MS + TRAIL_FADE_MS,
    )
  })

  it('separates an empty trail that has not shown yet from one that is over', () => {
    const plan = walk(0, 1)
    // The dice are still falling, nothing is drawn yet: empty, but alive.
    expect(trailSegments(plan, 0, 0)).toEqual([])
    expect(trailLifeMs(plan)).toBeGreaterThan(0)
    // One millisecond before the end there is still something to show...
    expect(trailSegments(plan, 0, trailLifeMs(plan) - 1).length).toBeGreaterThan(0)
    // ...and at the life's end the trail is over.
    expect(trailSegments(plan, 0, trailLifeMs(plan))).toEqual([])
  })
})
