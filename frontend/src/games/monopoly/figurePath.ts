/**
 * One SVG path for a piece silhouette (the ink of ``three/figureInk.ts``).
 *
 * Pure string work, no DOM, so the 2D chip and the tests share the exact
 * outline the flat token paints. Each loop becomes one closed subpath
 * (``M x y L x y ... Z``) in the 0..INK_BOX box; the caller fills the whole
 * path ``evenodd``, which is the rule the canvas painter uses too, so nested
 * loops keep their holes.
 */

import { FIGURE_INK } from './three/figureInk'
import type { PieceFigure } from './three/figures'

/** The SVG ``d`` attribute of one figure, every loop as its own subpath. */
export function inkPath(figure: PieceFigure): string {
  return FIGURE_INK[figure]
    .map((loop) => {
      const commands: string[] = []
      for (let index = 0; index < loop.length; index += 2) {
        const command = index === 0 ? 'M' : 'L'
        commands.push(`${command} ${loop[index]} ${loop[index + 1]}`)
      }
      return `${commands.join(' ')} Z`
    })
    .join(' ')
}
