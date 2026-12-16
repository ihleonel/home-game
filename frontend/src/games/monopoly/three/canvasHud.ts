import type { MonopolyView } from '../view'

/**
 * Whether the scene paints the HUD inside the canvas (S2, S7 of
 * ``monopoly-html-controls.md``).
 *
 * Only the spectator keeps it. A spectator holds no seat, so none of the HTML
 * chrome belongs to them and their view stays exactly as it was; the viewer
 * with a seat gets the chrome as HTML and a canvas that draws only the table.
 */
export function paintsCanvasHud(view: MonopolyView): boolean {
  return view.you === undefined
}
