/**
 * When the piece has landed after the move the server published.
 *
 * A roll response carries the destination and the result of the cell at once,
 * but the figure on the table still has to fall with the dice and travel there
 * (``Tokens`` in ``MonopolyTable3D.tsx``). The player screen has to wait for the
 * same moment before it shows what the cell gave -- the deed of a purchase, the
 * card of Arca Comunal or Suerte -- and it has to know when the figure is
 * actually moving, so it can say so while the traversal happens.
 *
 * The timing is the one the scene already follows, kept here in pure form so the
 * panel does not reach into the scene's refs: the move waits for the dice
 * (``DICE_TOTAL_MS``) and then walks one cell per ``WALK_STEP_MS``, or arcs once
 * for ``JUMP_MS`` when it is a jump. Both ends of the arithmetic are imported
 * from the modules that own them, so this cannot drift from the animation
 * without a test failing.
 */

import { DICE_TOTAL_MS } from './three/dice'
import { JUMP_MS, WALK_STEP_MS, type WalkPlan } from './three/walk'

/**
 * How far along the wait is, measured from the render the move arrived.
 *
 * ``rolling``: the dice are still falling and the figure has not left its cell.
 * ``moving``: the figure is hopping or jumping towards where it will land.
 * ``arrived``: it has landed, and whatever the cell gives may be shown.
 */
export type ArrivalPhase = 'rolling' | 'moving' | 'arrived'

/** How long the figure itself travels: one hop per cell, or one jump arc. */
export function moveMs(plan: WalkPlan): number {
  return plan.kind === 'walk' ? plan.steps * WALK_STEP_MS : JUMP_MS
}

/** How long from the move arriving until the figure has landed. */
export function arrivalMs(plan: WalkPlan): number {
  return DICE_TOTAL_MS + moveMs(plan)
}

/**
 * The phase at ``elapsedMs`` since the move arrived.
 *
 * Negative elapsed counts as the start of the wait, the same way the scene's
 * own pose treats it: nothing has moved yet.
 */
export function arrivalPhase(elapsedMs: number, plan: WalkPlan): ArrivalPhase {
  if (elapsedMs < DICE_TOTAL_MS) return 'rolling'
  if (elapsedMs < arrivalMs(plan)) return 'moving'
  return 'arrived'
}
