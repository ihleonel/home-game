/**
 * The 3D tones and layout helpers for board houses and hotels as pure data
 * (T6-T8 of ``monopoly-go-look.md``).
 *
 * Deterministic and free of ``three`` so the suite can pin it in Node (S4).
 */

import type { ColorGroup } from './board'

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

/** A classic house is green; hotels are red. */
export function buildingColour(_group: ColorGroup | null, hotel: boolean): string {
  if (hotel) return GROUP_TONES.red
  return GROUP_TONES.green
}

/** Evenly centre buildings while preserving a visible gap between footprints. */
export function buildingOffsets(count: number, width: number, gap: number): number[] {
  const pitch = width + gap
  return Array.from({ length: count }, (_, position) => (position - (count - 1) / 2) * pitch)
}

/** A classic house's square footprint, in cell units. */
const HOUSE_FOOTPRINT = 0.16
/** The visible gap between neighbouring houses in one row. */
const HOUSE_GAP = 0.06
/** The colour band's centre, measured from the cell centre (band is about 0.174 thick). */
const BAND_CENTRE = 0.398

/**
 * Where a property's houses sit: centred on the colour band along the side the
 * property lies on, so the name on the cell's inner area stays clear. Rows run
 * along X on the top and bottom sides and along Z on the left and right sides.
 *
 * Positions are relative to the cell centre; the house rotates to face its row.
 */
export function buildingBandPlacement(
  side: 'bottom' | 'top' | 'left' | 'right',
  count: number,
): { x: number; z: number; rotateY: number }[] {
  const offsets = buildingOffsets(count, HOUSE_FOOTPRINT, HOUSE_GAP)
  if (side === 'top' || side === 'bottom') {
    const z = side === 'top' ? BAND_CENTRE : -BAND_CENTRE
    return offsets.map((x) => ({ x, z, rotateY: 0 }))
  }
  const x = side === 'left' ? BAND_CENTRE : -BAND_CENTRE
  return offsets.map((z) => ({ x, z, rotateY: Math.PI / 2 }))
}
