// The 3D tones of the buildings as pure data: which colour a house or a hotel
// wears. Runs in Node; the scene only places them.

import { describe, expect, it } from 'vitest'
import {
  GROUP_TONES,
  HOTEL_BODY_DEPTH,
  HOTEL_BODY_HEIGHT,
  HOTEL_BODY_WIDTH,
  HOTEL_ROOF_OVERHANG,
  HOTEL_ROOF_RISE,
  HOUSE_BODY_DEPTH,
  HOUSE_BODY_WIDTH,
  HOUSE_ROOF_OVERHANG,
  GABLED_ROOF_PANEL_THICKNESS,
  buildingBandPlacement,
  buildingColour,
  buildingOffsets,
  hotelBandPlacement,
  gabledRoofPanels,
} from './scenery'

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
const HOUSE_FOOTPRINT = 0.176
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
    expect(HOUSE_BODY_DEPTH).toBeGreaterThan(0)
    expect(HOUSE_ROOF_OVERHANG).toBeGreaterThan(0)
    expect(GABLED_ROOF_PANEL_THICKNESS).toBeGreaterThan(0)

    const halfRun = HOUSE_BODY_DEPTH / 2 + HOUSE_ROOF_OVERHANG
    const roofAngle = Math.atan2(0.07, halfRun)
    const roofBandHalfExtent =
      halfRun + Math.sin(roofAngle) * GABLED_ROOF_PANEL_THICKNESS / 2

    for (const side of SIDES) {
      for (const count of [1, 2, 4]) {
        const placed = buildingBandPlacement(side, count)
        expect(placed).toHaveLength(count)

        const expectedRow = buildingOffsets(count, HOUSE_FOOTPRINT, HOUSE_GAP)
        for (const [index, point] of placed.entries()) {
          const bandAxis = perpendicular(side, point)
          const innerEdge = Math.abs(bandAxis) - roofBandHalfExtent
          const outerEdge = Math.abs(bandAxis) + roofBandHalfExtent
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

describe('hotelBandPlacement, hotels on the colour band', () => {
  it('centres one hotel on each band without covering the cell or property name', () => {
    expect(HOTEL_BODY_DEPTH).toBeGreaterThan(0)

    const hotelFootprint = HOTEL_BODY_DEPTH
    for (const side of SIDES) {
      const point = hotelBandPlacement(side)
      const bandAxis = perpendicular(side, point)
      const innerEdge = Math.abs(bandAxis) - hotelFootprint / 2
      const outerEdge = Math.abs(bandAxis) + hotelFootprint / 2

      expect(bandAxis).toBeCloseTo(BAND_COORD[side], 6)
      expect(innerEdge).toBeGreaterThanOrEqual(LABEL_BOUNDARY)
      expect(innerEdge).toBeGreaterThanOrEqual(CELL_HALF - 2 * BAND_HALF_THICKNESS)
      expect(outerEdge).toBeLessThanOrEqual(CELL_HALF)
      expect(point.rotateY).toBeCloseTo(isHorizontalRow(side) ? 0 : Math.PI / 2, 6)
    }
  })
})

describe('gabledRoofPanels, pitched roofs with eaves', () => {
  it('creates mirrored slopes that project beyond the walls on every edge', () => {
    expect(HOUSE_BODY_WIDTH).toBeGreaterThan(0)
    expect(HOUSE_BODY_DEPTH).toBeGreaterThan(0)
    expect(HOUSE_ROOF_OVERHANG).toBeGreaterThan(0)
    expect(GABLED_ROOF_PANEL_THICKNESS).toBeGreaterThan(0)

    const bodyWidth = HOUSE_BODY_WIDTH
    const bodyDepth = HOUSE_BODY_DEPTH
    const bodyHeight = 0.11
    const overhang = HOUSE_ROOF_OVERHANG
    const ridgeRise = 0.07
    const panels = gabledRoofPanels(bodyWidth, bodyDepth, bodyHeight, overhang, ridgeRise)
    const [left, right] = panels
    const halfRun = bodyDepth / 2 + overhang

    expect(panels).toHaveLength(2)
    expect(left.length).toBeCloseTo(bodyWidth + overhang * 2, 6)
    expect(left.slopeLength).toBeCloseTo(Math.hypot(halfRun, ridgeRise), 6)
    expect(left.z).toBeCloseTo(-right.z, 6)
    expect(left.y).toBeCloseTo(bodyHeight + ridgeRise / 2, 6)
    expect(right.y).toBeCloseTo(left.y, 6)
    expect(left.rotationX).toBeCloseTo(-Math.atan2(ridgeRise, halfRun), 6)
    expect(right.rotationX).toBeCloseTo(Math.atan2(ridgeRise, halfRun), 6)
    const verticalRise = Math.sin(Math.abs(left.rotationX)) * left.slopeLength / 2
    expect(left.y - verticalRise).toBeCloseTo(bodyHeight, 6)
    expect(left.y + verticalRise).toBeCloseTo(bodyHeight + ridgeRise, 6)
    expect(Math.abs(left.z) + Math.cos(left.rotationX) * left.slopeLength / 2).toBeCloseTo(
      halfRun,
      6,
    )
    const actualHalfExtent =
      Math.abs(left.z) +
      Math.cos(left.rotationX) * left.slopeLength / 2 +
      Math.sin(Math.abs(left.rotationX)) * GABLED_ROOF_PANEL_THICKNESS / 2
    const bandInnerEdge = BAND_CENTRE - actualHalfExtent
    const bandOuterEdge = BAND_CENTRE + actualHalfExtent
    expect(bandInnerEdge).toBeGreaterThanOrEqual(LABEL_BOUNDARY)
    expect(bandInnerEdge).toBeGreaterThanOrEqual(CELL_HALF - 2 * BAND_HALF_THICKNESS)
    expect(bandOuterEdge).toBeLessThanOrEqual(CELL_HALF)
    const fourHouseCentres = buildingOffsets(4, HOUSE_FOOTPRINT, HOUSE_GAP)
    expect(Math.abs(fourHouseCentres[0]) + left.length / 2).toBeLessThanOrEqual(CELL_HALF)
    expect(fourHouseCentres[1] - fourHouseCentres[0]).toBeGreaterThanOrEqual(left.length)
  })
})

describe('hotel gabled roof, on the colour band', () => {
  it('adds eaves while keeping the full hotel roof clear of the label and cell edge', () => {
    expect(HOTEL_BODY_WIDTH).toBeGreaterThan(0)
    expect(HOTEL_BODY_HEIGHT).toBeGreaterThan(0)
    expect(HOTEL_ROOF_OVERHANG).toBeGreaterThan(0)
    expect(HOTEL_ROOF_RISE).toBeGreaterThan(0)

    const panels = gabledRoofPanels(
      HOTEL_BODY_WIDTH,
      HOTEL_BODY_DEPTH,
      HOTEL_BODY_HEIGHT,
      HOTEL_ROOF_OVERHANG,
      HOTEL_ROOF_RISE,
    )
    const [left, right] = panels
    const halfRun = HOTEL_BODY_DEPTH / 2 + HOTEL_ROOF_OVERHANG
    const roofHalfExtent =
      Math.abs(left.z) +
      Math.cos(left.rotationX) * left.slopeLength / 2 +
      Math.sin(Math.abs(left.rotationX)) * GABLED_ROOF_PANEL_THICKNESS / 2

    expect(left.length).toBeCloseTo(HOTEL_BODY_WIDTH + 2 * HOTEL_ROOF_OVERHANG, 6)
    expect(left.length).toBeGreaterThan(HOTEL_BODY_WIDTH)
    expect(left.rotationX).toBeCloseTo(-Math.atan2(HOTEL_ROOF_RISE, halfRun), 6)
    expect(right.rotationX).toBeCloseTo(Math.atan2(HOTEL_ROOF_RISE, halfRun), 6)
    expect(roofHalfExtent).toBeLessThanOrEqual(BAND_HALF_THICKNESS)

    for (const side of SIDES) {
      const point = hotelBandPlacement(side)
      const bandAxis = perpendicular(side, point)
      const innerEdge = Math.abs(bandAxis) - roofHalfExtent
      const outerEdge = Math.abs(bandAxis) + roofHalfExtent

      expect(innerEdge).toBeGreaterThanOrEqual(LABEL_BOUNDARY)
      expect(innerEdge).toBeGreaterThanOrEqual(CELL_HALF - 2 * BAND_HALF_THICKNESS)
      expect(outerEdge).toBeLessThanOrEqual(CELL_HALF)
      expect(Math.abs(along(side, point)) + left.length / 2).toBeLessThanOrEqual(CELL_HALF)
      expect(point.rotateY).toBeCloseTo(isHorizontalRow(side) ? 0 : Math.PI / 2, 6)
    }
  })
})
