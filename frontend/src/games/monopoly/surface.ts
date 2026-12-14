/**
 * The console: what the player reads and presses, described as plates.
 *
 * The seat's board used to carry its status strip and its whole panel as HTML
 * over the scene (S9 of ``monopoly-3d-table.md``, superseded by
 * ``monopoly-full-3d.md``). Printed on the table instead, the console is one
 * canvas texture holding every plate, so the pointer is resolved against the
 * very rects the painter used: no mesh per control, and no second layout to
 * drift from the painted one.
 *
 * This module owns the geometry and the hit rule and nothing else. What each
 * plate says is ``console.ts``; how it is painted is ``three/consoleInk.ts``.
 * Both read these rects, so the picture, the mirror and the hit test cannot
 * disagree about where a control is.
 */

/** The plates, in paint order: later ones are drawn, and hit, on top. */
export type SurfaceId = 'readout' | 'detail' | 'tabs' | 'pane' | 'actions' | 'dialog'

/**
 * A plate's box in texture pixels, origin at the top-left corner.
 *
 * Boundaries are half-open on purpose: the left and top edges belong to the
 * plate and the right and bottom edges belong to whatever comes next, so two
 * neighbouring plates never claim the same pixel column.
 */
export type SurfaceRect = {
  x: number
  y: number
  width: number
  height: number
}

/** One line of painted text, with the weight the painter gives it. */
export type SurfaceText = {
  text: string
  role: 'title' | 'label' | 'value' | 'body'
}

/** One pressable zone inside a plate. ``enabled`` is the view's decision. */
export type SurfaceAction = {
  id: string
  label: string
  enabled: boolean
}

/** One plate: where it sits, what it says and what can be pressed in it. */
export type Surface = {
  id: SurfaceId
  rect: SurfaceRect
  lines: SurfaceText[]
  actions: SurfaceAction[]
}

/** Everything the console shows for one state of the match. */
export type ConsoleModel = {
  surfaces: Surface[]
}

/** A point in texture pixels. */
export type SurfacePoint = {
  x: number
  y: number
}

function holds(rect: SurfaceRect, point: SurfacePoint): boolean {
  return (
    point.x >= rect.x &&
    point.x < rect.x + rect.width &&
    point.y >= rect.y &&
    point.y < rect.y + rect.height
  )
}

/**
 * The plate under a point, or ``null`` over bare table.
 *
 * The walk goes backwards because ``surfaces`` is in paint order: the last one
 * written is the one the player sees on top, so it is the one that takes the
 * press. Plate boundaries never overlap in practice, but a raised dialog does
 * cover a panel, and that is exactly the case this rule decides.
 */
export function surfaceAt(model: ConsoleModel, point: SurfacePoint): Surface | null {
  for (let index = model.surfaces.length - 1; index >= 0; index -= 1) {
    const surface = model.surfaces[index]
    if (holds(surface.rect, point)) {
      return surface
    }
  }
  return null
}
