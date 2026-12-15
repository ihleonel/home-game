// The low-poly scenery as pure data: which colours a building wears and where
// the city sits around the board. Runs in Node; the scene only places it.

import { describe, expect, it } from 'vitest'
import { GRID_SIZE } from './grid'
import { GROUP_TONES, buildingColour, sceneryLayout } from './scenery'

const centre = GRID_SIZE / 2
const half = GRID_SIZE / 2 + 1.5
const outsideSidewalk = (x: number, z: number, width = 0, depth = 0): boolean =>
  x - width / 2 >= centre + half ||
  x + width / 2 <= centre - half ||
  z - depth / 2 >= centre + half ||
  z + depth / 2 <= centre - half

describe('buildingColour, the tones each building wears', () => {
  it('paints a house in its group tone and a hotel in red', () => {
    expect(buildingColour('brown', false)).toBe(GROUP_TONES.brown)
    expect(buildingColour('dark_blue', false)).toBe(GROUP_TONES.dark_blue)
    expect(buildingColour('brown', true)).toBe(GROUP_TONES.red)
  })

  it('falls back to the green house when a space has no group', () => {
    expect(buildingColour(null, false)).toBe(GROUP_TONES.green)
  })
})

describe('sceneryLayout, the city around the board', () => {
  it('is deterministic, so a repaint never moves the city', () => {
    expect(sceneryLayout()).toEqual(sceneryLayout())
  })

  it('keeps every block clear of the board and its sidewalk', () => {
    const layout = sceneryLayout()

    for (const block of layout.blocks) {
      expect(outsideSidewalk(block.x, block.z, block.width, block.depth)).toBe(true)
    }
  })

  it('never overlaps two blocks', () => {
    const blocks = sceneryLayout().blocks

    for (let i = 0; i < blocks.length; i += 1) {
      for (let j = i + 1; j < blocks.length; j += 1) {
        const a = blocks[i]
        const b = blocks[j]
        const apart =
          a.x + a.width / 2 <= b.x - b.width / 2 ||
          b.x + b.width / 2 <= a.x - a.width / 2 ||
          a.z + a.depth / 2 <= b.z - b.depth / 2 ||
          b.z + b.depth / 2 <= a.z - a.depth / 2
        expect([i, j, apart]).toEqual([i, j, true])
      }
    }
  })

  it('puts blocks on all four sides of the board', () => {
    const blocks = sceneryLayout().blocks
    const sides = { front: 0, back: 0, left: 0, right: 0 }

    for (const block of blocks) {
      const dx = block.x - centre
      const dz = block.z - centre
      if (Math.abs(dx) > Math.abs(dz)) {
        if (dx > 0) sides.right += 1
        else sides.left += 1
      } else if (dz > 0) sides.front += 1
      else sides.back += 1
    }

    expect(sides.front).toBeGreaterThanOrEqual(2)
    expect(sides.back).toBeGreaterThanOrEqual(2)
    expect(sides.left).toBeGreaterThanOrEqual(2)
    expect(sides.right).toBeGreaterThanOrEqual(2)
  })

  it('keeps the front corridor clear for the console of the table view', () => {
    const front = sceneryLayout().blocks.filter(
      (block) => block.z - block.depth / 2 > centre + half && Math.abs(block.x - centre) < 5,
    )

    for (const block of front) {
      expect(block.z - block.depth / 2).toBeGreaterThan(centre + 8.4)
    }
  })

  it('plants trees and lamps outside the sidewalk', () => {
    const layout = sceneryLayout()

    expect(layout.trees.length).toBeGreaterThanOrEqual(8)
    expect(layout.lamps.length).toBeGreaterThanOrEqual(4)
    for (const tree of layout.trees) expect(outsideSidewalk(tree.x, tree.z)).toBe(true)
    for (const lamp of layout.lamps) expect(outsideSidewalk(lamp.x, lamp.z)).toBe(true)
  })
})
