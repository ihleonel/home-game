/**
 * The HUD's animation curves (T16 of ``monopoly-go-look.md``), pure and
 * Node-testable: a press bounces once and returns, and a floating cash note
 * rises linearly until it clears. The scene layer reads them each frame and
 * ``prefers-reduced-motion`` skips them entirely.
 */

/** Clamp a number into ``[0, 1]``. */
function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0
  return Math.min(1, Math.max(0, value))
}

/** A press bounce: 0 at the start, 1 at the middle, 0 at the end. */
export function bounceCurve(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0) return 0
  const t = clamp01(elapsedMs / durationMs)
  return Math.sin(Math.PI * t)
}

/** A floating note's rise: 0 at the start, 1 when it clears (and then it stays). */
export function popupRise(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0) return 1
  return clamp01(elapsedMs / durationMs)
}
