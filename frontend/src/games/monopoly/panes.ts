/**
 * The three views of a match screen as pure data.
 *
 * The console prints these tabs on the table and the accessible mirror
 * announces them, so the list, its order, the keyboard walk and what a view
 * waits on live here, in a module that runs in Node, instead of inside the
 * panel that draws them (S7 of ``monopoly-full-3d.md``).
 */

/**
 * The three views of a match screen (S1 of ``monopoly-view-switcher.md``).
 *
 * The player moves between them and only one is on screen at a time. They split
 * the table's information the way a player uses it: the board, the seat's own
 * estate, and the state the whole table shares.
 */
export type MonopolyPane = 'tablero' | 'cartera' | 'mesa'

/** The tab strip, in the order it is drawn (S1). */
export const PANES: readonly { key: MonopolyPane; label: string }[] = [
  { key: 'tablero', label: 'Tablero' },
  { key: 'cartera', label: 'Cartera' },
  { key: 'mesa', label: 'Mesa' },
]

/**
 * The view a match opens on: the board.
 *
 * A turn starts by reading the board and every other view is a detour from it,
 * so the board is what the player comes back to.
 */
export const OPENING_PANE: MonopolyPane = 'tablero'

/**
 * The accessible name of a view's tab, or ``undefined`` when the tab needs no
 * more than its own label (S6/S16).
 *
 * Two views can have something waiting in them, and they wait for different
 * things: the table waits on the offers nobody has answered, and the wallet waits
 * on the actions the server offered on the seat's own properties, which are the
 * buttons its cards hold. Both are returned the same way, so the tab's visible
 * count and its announced one are built from a single value and cannot disagree.
 *
 * A bare count read aloud is a number with no meaning, so the strip keeps the
 * visible badge decorative and states the fact in the tab's name instead, where
 * a screen reader reaches it without reading a stray digit.
 */
export type PaneWaiting = { count: number; noun: string }

export function paneWaiting(
  pane: MonopolyPane,
  openOffers: number,
  propertyActions: number,
): PaneWaiting | null {
  if (pane === 'mesa' && openOffers > 0) {
    return { count: openOffers, noun: openOffers === 1 ? 'oferta abierta' : 'ofertas abiertas' }
  }
  if (pane === 'cartera' && propertyActions > 0) {
    return {
      count: propertyActions,
      noun:
        propertyActions === 1 ? 'acción sobre tus propiedades' : 'acciones sobre tus propiedades',
    }
  }
  return null
}

/**
 * The view an arrow, Home or End key moves to, or ``null`` for a key the strip
 * does not handle (S1).
 *
 * The two arrows wrap around the ends so the last view never dead-ends. The
 * strip deliberately does not move focus itself: the roving ``tabIndex`` leaves
 * exactly the open view's tab reachable, so the view on screen and the tab the
 * keyboard reaches can never disagree.
 */
export function paneForKey(current: MonopolyPane, key: string): MonopolyPane | null {
  const index = PANES.findIndex((pane) => pane.key === current)
  switch (key) {
    case 'ArrowRight':
      return PANES[(index + 1) % PANES.length].key
    case 'ArrowLeft':
      return PANES[(index - 1 + PANES.length) % PANES.length].key
    case 'Home':
      return PANES[0].key
    case 'End':
      return PANES[PANES.length - 1].key
    default:
      return null
  }
}
