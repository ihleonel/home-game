/**
 * Where the printed board and the console sit on the table, in plain numbers.
 *
 * No ``three`` import: the scene, the camera arithmetic and the suite all read
 * the same placement, so the plate the scene draws and the frame the camera
 * solves for cannot drift (S7 of ``monopoly-full-3d.md``).
 */

import { GRID_SIZE } from '../grid'

/** How thick the board is, which is what makes it read as an object. */
export const SLAB_THICKNESS = 0.12

/**
 * How far the cells float above the slab's top face.
 *
 * They used to sit exactly on it (``SLAB_THICKNESS / 2``), which made the cell
 * planes and the slab's top two coplanar surfaces: the depth test could not
 * decide between them, and the printed surface came out striped and shimmering
 * while the table turned. Two millimetres -- in a board where a cell is one
 * unit -- is invisible and far more than the depth buffer needs.
 */
export const BOARD_LIFT = 0.002

/** The face the printed board is glued to: the slab's top, plus that gap. */
export const BOARD_TOP = SLAB_THICKNESS / 2 + BOARD_LIFT

/**
 * The console plate in board coordinates: its centre on the table and its
 * width in cells. The atlas decides the rest of the plane's size (its aspect),
 * and ``camera.ts`` turns a texture rect into the world through this same
 * placement.
 */
export const CONSOLE_PLACE: { position: [number, number, number]; width: number } = {
  position: [GRID_SIZE / 2, BOARD_TOP, GRID_SIZE + 2.4],
  width: 8,
}
