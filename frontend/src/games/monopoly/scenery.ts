/**
 * The low-poly scenery around the board as pure data (T6-T8 of
 * ``monopoly-go-look.md``): the tones a building wears and where the sidewalk,
 * the city blocks, the trees and the lamps sit.
 *
 * Deterministic and free of ``three`` so the suite can pin it in Node (S4); the
 * scene only reads the layout and places boxes, cones and cylinders on it.
 */

import type { ColorGroup } from './board'
import { GRID_SIZE } from './grid'

/** Width of the sidewalk band around the board, in cells. */
export const SIDEWALK_MARGIN = 1.5

/**
 * The eight colour groups, in bright tones of the HUD palette family (S3).
 * The printed cells keep their own band colours; these dress the 3D houses.
 */
export const GROUP_TONES: Readonly<Record<ColorGroup, string>> = {
  brown: '#8a5a2e',
  light_blue: '#6cc4e8',
  pink: '#e0559a',
  orange: '#f08a24',
  red: '#d93a32',
  yellow: '#f2c11c',
  green: '#2f9e5b',
  dark_blue: '#2a56b0',
}

/** The tone one building wears: a house takes its group's tone, a hotel is red. */
export function buildingColour(group: ColorGroup | null, hotel: boolean): string {
  if (hotel) return GROUP_TONES.red
  return group === null ? GROUP_TONES.green : GROUP_TONES[group]
}

export type SceneryBlock = {
  x: number
  z: number
  width: number
  depth: number
  height: number
  tone: string
  roof: string
}

export type SceneryTree = { x: number; z: number; scale: number; round: boolean }
export type SceneryLamp = { x: number; z: number }

export type SceneryLayout = {
  sidewalk: { size: number; thickness: number; y: number }
  blocks: SceneryBlock[]
  trees: SceneryTree[]
  lamps: SceneryLamp[]
}

/** Deterministic pseudo-random in [0, 1) from an integer seed. */
function noise(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

const BLOCKS_PER_SIDE = 3
const SIDE_REACH = 8.0
/** The front row stands farther out to keep the table console corridor clear. */
const FRONT_EXTRA_REACH = 3.2
const BLOCK_TONES = ['#f2d7a8', '#e7b78e', '#d9c8b0', '#cfd9c4', '#eec4b4', '#f0e0c2']
const ROOF_TONES = ['#c98f5e', '#b9684e', '#a99a80', '#8fa48c', '#c98f8f', '#c9b58c']

/** One row of blocks along a side: ``axis`` is the side's normal axis. */
function sideBlocks(
  side: number,
  axis: 'x' | 'z',
  sign: 1 | -1,
  reach: number,
  centre: number,
): SceneryBlock[] {
  const blocks: SceneryBlock[] = []
  let cursor = -5.2
  for (let k = 0; k < BLOCKS_PER_SIDE; k += 1) {
    const seed = side * 10 + k
    const along = 2.4 + noise(seed) * 1.4
    const radial = 1.5 + noise(seed + 0.5) * 0.7
    const height = 1.6 + noise(seed + 1.5) * 2.8
    const toneIndex = Math.floor(noise(seed + 2.5) * BLOCK_TONES.length)
    const middle = cursor + along / 2
    cursor += along + 0.5
    const offset = centre + sign * (reach + radial / 2)
    blocks.push({
      x: axis === 'z' ? centre + middle : offset,
      z: axis === 'z' ? offset : centre + middle,
      width: axis === 'z' ? along : radial,
      depth: axis === 'z' ? radial : along,
      height,
      tone: BLOCK_TONES[toneIndex],
      roof: ROOF_TONES[toneIndex],
    })
  }
  return blocks
}

/**
 * Where the scenery sits around the board.
 *
 * The sidewalk wraps the board with a band on every side and its top sits at
 * the slab's bottom, so the board reads as resting on it. The blocks stand in
 * one row per side, deterministic for a given side and slot, and the front row
 * is pushed farther out until the HUD replaces the lying console.
 */
export function sceneryLayout(): SceneryLayout {
  const centre = GRID_SIZE / 2
  const size = GRID_SIZE + SIDEWALK_MARGIN * 2
  const outer = size / 2
  const thickness = 0.16
  const side = GRID_SIZE + SIDEWALK_MARGIN
  return {
    sidewalk: { size, thickness, y: -0.06 - thickness / 2 },
    blocks: [
      ...sideBlocks(0, 'z', -1, SIDE_REACH, centre),
      ...sideBlocks(1, 'z', 1, SIDE_REACH + FRONT_EXTRA_REACH, centre),
      ...sideBlocks(2, 'x', -1, SIDE_REACH, centre),
      ...sideBlocks(3, 'x', 1, SIDE_REACH, centre),
    ],
    trees: [
      { x: centre - outer - 0.7, z: centre - outer - 0.7, scale: 1.1, round: true },
      { x: centre + outer + 0.7, z: centre - outer - 0.7, scale: 1.0, round: false },
      { x: centre - outer - 0.7, z: centre + outer + 0.7, scale: 0.95, round: false },
      { x: centre + outer + 0.7, z: centre + outer + 0.7, scale: 1.15, round: true },
      { x: centre - outer - 0.9, z: centre - 2.2, scale: 1.0, round: true },
      { x: centre + outer + 0.9, z: centre - 2.0, scale: 1.05, round: false },
      { x: centre - outer - 0.9, z: centre + 2.4, scale: 0.9, round: false },
      { x: centre + outer + 0.9, z: centre + 2.2, scale: 1.1, round: true },
      { x: centre - 2.4, z: centre - outer - 0.8, scale: 0.95, round: true },
      { x: centre + 2.2, z: centre - outer - 0.8, scale: 1.05, round: false },
      { x: centre - side + 0.8, z: centre - outer - 0.9, scale: 0.9, round: true },
      { x: centre + side - 0.8, z: centre - outer - 0.9, scale: 1.0, round: false },
    ],
    lamps: [
      { x: centre - outer - 0.3, z: centre - outer + 0.4 },
      { x: centre + outer + 0.3, z: centre - outer + 0.4 },
      { x: centre - outer - 0.3, z: centre + outer - 3.2 },
      { x: centre + outer + 0.3, z: centre + outer - 3.2 },
      { x: centre - outer + 3.4, z: centre - outer - 0.3 },
      { x: centre + outer - 3.4, z: centre - outer - 0.3 },
    ],
  }
}
