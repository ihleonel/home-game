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

/** A classic house's box body width (along its row) and depth (across the band), in cell units. */
export const HOUSE_BODY_WIDTH = 0.14
export const HOUSE_BODY_DEPTH = 0.13
/** How far each gabled roof slope projects past the walls on every edge. */
export const HOUSE_ROOF_OVERHANG = 0.018
/** The thickness shared by the two slopes of a gabled roof. */
export const GABLED_ROOF_PANEL_THICKNESS = 0.01
/** A classic house's footprint along its row: body width plus both eaves. */
const HOUSE_FOOTPRINT = HOUSE_BODY_WIDTH + 2 * HOUSE_ROOF_OVERHANG
/** A hotel's box body width (along its row) and depth (across the band), in cell units. */
export const HOTEL_BODY_WIDTH = 0.38
export const HOTEL_BODY_DEPTH = 0.13
/** A hotel's box body height; its gabled roof rises above it. */
export const HOTEL_BODY_HEIGHT = 0.15
/** How far each hotel roof slope projects past the walls on every edge. */
export const HOTEL_ROOF_OVERHANG = 0.012
/** How far the hotel roof's ridge rises above the walls. */
export const HOTEL_ROOF_RISE = 0.07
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

/** Where a hotel's single footprint sits on the property's colour band. */
export function hotelBandPlacement(
  side: 'bottom' | 'top' | 'left' | 'right',
): { x: number; z: number; rotateY: number } {
  if (side === 'top' || side === 'bottom') {
    return { x: 0, z: side === 'top' ? BAND_CENTRE : -BAND_CENTRE, rotateY: 0 }
  }
  return {
    x: side === 'left' ? BAND_CENTRE : -BAND_CENTRE,
    z: 0,
    rotateY: Math.PI / 2,
  }
}

/** Dimensions and slopes of the two panels making a gabled roof with eaves. */
export function gabledRoofPanels(
  bodyWidth: number,
  bodyDepth: number,
  bodyHeight: number,
  overhang: number,
  ridgeRise: number,
) {
  const halfRun = bodyDepth / 2 + overhang
  const slopeLength = Math.hypot(halfRun, ridgeRise)
  const angle = Math.atan2(ridgeRise, halfRun)
  return [-1, 1].map((side) => ({
    length: bodyWidth + overhang * 2,
    slopeLength,
    y: bodyHeight + ridgeRise / 2,
    z: side * halfRun / 2,
    rotationX: side * angle,
  }))
}
