import { figureFor } from './three/figures'
import { inkPath } from './figurePath'

/**
 * The piece a player chose, drawn as the same silhouette the board prints on
 * the token. Decorative: the name next to it is what a screen reader hears.
 * An unknown or empty marker falls back to the neutral counter.
 */
export function MarkerFigure({ marker }: { marker: string }) {
  return (
    <svg aria-hidden="true" className="monopoly-marker" viewBox="0 0 100 100">
      <path d={inkPath(figureFor(marker))} fillRule="evenodd" />
    </svg>
  )
}
