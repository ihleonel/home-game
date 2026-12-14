/**
 * The console's plates as paint: paper, rule and one line of text per readout
 * (S4 of ``monopoly-full-3d.md``).
 *
 * The console is one canvas texture, so this is the brush that fills it. It
 * decides nothing about content -- it receives the ``Surface`` that
 * ``console.ts`` built and the ``rect`` the hit test already uses, and draws
 * exactly inside that box. Three readers consume one model (S7), and this is the
 * only one that touches a 2D context.
 *
 * No binary asset (S3 of ``monopoly-3d-table.md``): the paper and the ink are
 * constants, the face is the system's, and the paint is the same in the atlas
 * and on the table.
 */

import { TOKEN_PAPER } from './figureTexture'
import type { Surface, SurfaceText } from '../surface'

/**
 * The paper of a plate: the same one the printed chips use.
 *
 * Shared by import rather than by value (S1: one theme, not four papers). A
 * plate and a chip lie on the same table, and four near-whites that differ by
 * two points in lightness read as a mistake, not as layers.
 */
export const PLATE_PAPER = TOKEN_PAPER

/** The ink of a plate's strongest lines: the turn, the money. */
export const PLATE_INK = '#241f2e'

/** The softer ink of a label, so it sits behind the value it names. */
export const PLATE_SOFT = '#56516a'

/** The rule that closes a plate against its neighbours. */
export const PLATE_RULE = '#2b2733'

/** The inset between a plate's edge and its text, in texture pixels. */
export const PLATE_PADDING = 18

/** A line's baseline advance, as a multiple of its own face. */
export const LINE_HEIGHT = 1.4

/** No downloaded font (S3): the stack is whatever the system already has. */
const FONT_STACK = 'system-ui, sans-serif'

/** The rule's width, in texture pixels. */
const RULE_WIDTH = 2

/**
 * The face, the weight and the ink of every role the model can name.
 *
 * A complete ``Record`` on purpose: adding a ``SurfaceText`` role without giving
 * it a face fails to compile instead of printing at the last role's size.
 */
export const TYPE_SCALE: Readonly<
  Record<SurfaceText['role'], { size: number; weight: number; ink: string }>
> = {
  title: { size: 40, weight: 800, ink: PLATE_INK },
  value: { size: 28, weight: 700, ink: PLATE_INK },
  body: { size: 22, weight: 400, ink: PLATE_INK },
  label: { size: 18, weight: 600, ink: PLATE_SOFT },
}

/**
 * Paint one plate inside its own rect.
 *
 * The rect is cleared first: the atlas paints many plates into one canvas and a
 * plate may be repainted, so a stale line under a new one would be a bug that
 * survives every unit test. The paper fills the whole rect -- the plate owns
 * every pixel the hit test gives it -- and the lines run from the padding down,
 * each with its own face and ink.
 */
/** The face of an action's label: the body size, so a button reads like the plate's text. */
const ACTION_FACE = TYPE_SCALE.body

/**
 * Paint the pressable zones of a plate, each inside its own rect.
 *
 * The box is painted first and the label centred in it, over the very rectangle
 * the hit test reads. A disabled action is the view already on screen: it keeps
 * its box and drops to the soft ink, so the tab reads as printed rather than as
 * a control that does nothing.
 */
export function paintActions(ctx: CanvasRenderingContext2D, surface: Surface): void {
  for (const action of surface.actions) {
    const { rect } = action
    ctx.fillStyle = PLATE_PAPER
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height)
    ctx.lineWidth = RULE_WIDTH
    ctx.strokeStyle = PLATE_RULE
    ctx.strokeRect(rect.x, rect.y, rect.width, rect.height)
    ctx.font = `${ACTION_FACE.weight} ${ACTION_FACE.size}px ${FONT_STACK}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = action.enabled ? PLATE_INK : PLATE_SOFT
    ctx.fillText(
      action.label,
      rect.x + rect.width / 2,
      rect.y + rect.height / 2,
      rect.width - 2 * PLATE_PADDING,
    )
  }
}

export function paintSurface(ctx: CanvasRenderingContext2D, surface: Surface): void {
  const { rect } = surface
  ctx.clearRect(rect.x, rect.y, rect.width, rect.height)
  ctx.fillStyle = PLATE_PAPER
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height)
  ctx.lineWidth = RULE_WIDTH
  ctx.strokeStyle = PLATE_RULE
  ctx.strokeRect(rect.x, rect.y, rect.width, rect.height)

  const left = rect.x + PLATE_PADDING
  const maxWidth = rect.width - 2 * PLATE_PADDING
  let baseline = rect.y + PLATE_PADDING
  for (const line of surface.lines) {
    const type = TYPE_SCALE[line.role]
    baseline += type.size * LINE_HEIGHT
    ctx.font = `${type.weight} ${type.size}px ${FONT_STACK}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = type.ink
    ctx.fillText(line.text, left, baseline, maxWidth)
  }
  paintActions(ctx, surface)
}
