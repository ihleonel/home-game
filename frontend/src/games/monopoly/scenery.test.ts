// The 3D tones of the buildings as pure data: which colour a house or a hotel
// wears. Runs in Node; the scene only places them.

import { describe, expect, it } from 'vitest'
import { GROUP_TONES, buildingBandPlacement, buildingColour, buildingOffsets } from './scenery'

describe('buildingColour, the tones each building wears', () => {
  it('paints every house classic green and leaves hotels red', () => {
    expect(buildingColour('brown', false)).toBe(GROUP_TONES.green)
    expect(buildingColour('dark_blue', false)).toBe(GROUP_TONES.green)
    expect(buildingColour('brown', true)).toBe(GROUP_TONES.red)
  })

  it('falls back to the green house when a space has no group', () => {
    expect(buildingColour(null, false)).toBe(GROUP_TONES.green)
  })
})

describe('buildingOffsets, spacing houses along a property', () => {
  it('centres one house and keeps multiple houses separated inside one cell', () => {
    expect(buildingOffsets(1, 0.18, 0.06)).toEqual([0])

    const two = buildingOffsets(2, 0.18, 0.06)
    expect(two[1] - two[0] - 0.18).toBeCloseTo(0.06)

    const four = buildingOffsets(4, 0.18, 0.06)
    expect(four).toHaveLength(4)
    expect(four[1] - four[0] - 0.18).toBeCloseTo(0.06)
    expect(four[2] - four[1] - 0.18).toBeCloseTo(0.06)
    expect(four[3] - four[2] - 0.18).toBeCloseTo(0.06)
    expect(Math.abs(four[0]) + 0.09).toBeLessThanOrEqual(0.5)
    expect(Math.abs(four[3]) + 0.09).toBeLessThanOrEqual(0.5)
  })
})

type Side = 'bottom' | 'top' | 'left' | 'right'

const BAND_CENTRE = 0.398
const BAND_HALF_THICKNESS = 0.087
const LABEL_BOUNDARY = 0.254
const CELL_HALF = 0.485
const HOUSE_FOOTPRINT = 0.16
const HOUSE_GAP = 0.06
const SIDES: Side[] = ['bottom', 'top', 'left', 'right']
const BAND_COORD: Readonly<Record<Side, number>> = {
  bottom: -BAND_CENTRE,
  top: BAND_CENTRE,
  left: BAND_CENTRE,
  right: -BAND_CENTRE,
}
const isHorizontalRow = (side: Side) => side === 'bottom' || side === 'top'
const perpendicular = (side: Side, point: { x: number; z: number }) =>
  isHorizontalRow(side) ? point.z : point.x
const along = (side: Side, point: { x: number; z: number }) =>
  isHorizontalRow(side) ? point.x : point.z

describe('buildingBandPlacement, houses on the colour band', () => {
  it('places 1, 2, and 4 houses on each band without covering the cell or label', () => {
    for (const side of SIDES) {
      for (const count of [1, 2, 4]) {
        const placed = buildingBandPlacement(side, count)
        expect(placed).toHaveLength(count)

        const expectedRow = buildingOffsets(count, HOUSE_FOOTPRINT, HOUSE_GAP)
        for (const [index, point] of placed.entries()) {
          const bandAxis = perpendicular(side, point)
          const innerEdge = Math.abs(bandAxis) - HOUSE_FOOTPRINT / 2
          const outerEdge = Math.abs(bandAxis) + HOUSE_FOOTPRINT / 2
          expect(bandAxis).toBeCloseTo(BAND_COORD[side], 6)
          expect(along(side, point)).toBeCloseTo(expectedRow[index], 6)
          expect(innerEdge).toBeGreaterThanOrEqual(LABEL_BOUNDARY)
          expect(innerEdge).toBeGreaterThanOrEqual(CELL_HALF - 2 * BAND_HALF_THICKNESS)
          expect(outerEdge).toBeLessThanOrEqual(CELL_HALF)
          expect(point.rotateY).toBeCloseTo(isHorizontalRow(side) ? 0 : Math.PI / 2, 6)
        }
      }
    }
  })
})
