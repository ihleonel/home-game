import { describe, expect, it } from 'vitest'
import { DICE_TOTAL_MS } from './three/dice'
import { JUMP_MS, WALK_MAX_STEPS, WALK_STEP_MS, walkPlan } from './three/walk'
import { arrivalMs, arrivalPhase, moveMs } from './arrival'

/** The plan for a move the server published, or a failure if there is none. */
function plan(from: number, to: number) {
  const made = walkPlan(from, to)
  if (made === null) throw new Error(`the move from ${from} to ${to} has to exist`)
  return made
}

describe('when the piece has landed after a move', () => {
  it('measures a walk as one hop per cell and a jump as its single arc', () => {
    expect(moveMs(plan(0, 3))).toBe(3 * WALK_STEP_MS)
    expect(moveMs({ kind: 'jump', to: 10 })).toBe(JUMP_MS)
  })

  it('counts the dice fall before the move, so arrival is the whole wait', () => {
    expect(arrivalMs(plan(0, 3))).toBe(DICE_TOTAL_MS + 3 * WALK_STEP_MS)
    expect(arrivalMs({ kind: 'jump', to: 10 })).toBe(DICE_TOTAL_MS + JUMP_MS)
    expect(arrivalMs(plan(0, WALK_MAX_STEPS))).toBe(
      DICE_TOTAL_MS + WALK_MAX_STEPS * WALK_STEP_MS,
    )
  })

  it('is rolling while the dice fall, moving while the piece travels, arrived on landing', () => {
    const three = plan(0, 3)
    const landing = arrivalMs(three)
    expect(arrivalPhase(0, three)).toBe('rolling')
    // Before the view's own moment there is nothing to wait for but the dice.
    expect(arrivalPhase(-50, three)).toBe('rolling')
    expect(arrivalPhase(DICE_TOTAL_MS - 1, three)).toBe('rolling')
    expect(arrivalPhase(DICE_TOTAL_MS, three)).toBe('moving')
    expect(arrivalPhase(landing - 1, three)).toBe('moving')
    expect(arrivalPhase(landing, three)).toBe('arrived')
    expect(arrivalPhase(landing + 5000, three)).toBe('arrived')
  })

  it('treats a jump the same way, with its own shorter travel', () => {
    const jump = { kind: 'jump' as const, to: 10 }
    expect(arrivalPhase(DICE_TOTAL_MS, jump)).toBe('moving')
    expect(arrivalPhase(DICE_TOTAL_MS + JUMP_MS - 1, jump)).toBe('moving')
    expect(arrivalPhase(DICE_TOTAL_MS + JUMP_MS, jump)).toBe('arrived')
  })
})
