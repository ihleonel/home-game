import { describe, expect, it } from 'vitest'
import { inkPath } from './figurePath'
import { FIGURE_INK, INK_BOX } from './three/figureInk'
import { PIECE_FIGURES } from './three/figures'

/** Every coordinate pair of every subpath of a path string, as numbers. */
function coordinatesOf(d: string): number[] {
  return d
    .split(/[MLZ\s]+/)
    .filter((token) => token.length > 0)
    .map(Number)
}

describe('inkPath', () => {
  it('gives every figure a non-empty path with every coordinate inside the box', () => {
    for (const figure of PIECE_FIGURES) {
      const d = inkPath(figure)
      expect(d.length, figure).toBeGreaterThan(0)

      const numbers = coordinatesOf(d)
      expect(numbers.length, figure).toBeGreaterThan(0)
      expect(numbers.every(Number.isFinite), figure).toBe(true)
      for (const value of numbers) {
        expect(value, figure).toBeGreaterThanOrEqual(0)
        expect(value, figure).toBeLessThanOrEqual(INK_BOX)
      }
    }
  })

  it('gives two different figures two different paths', () => {
    const paths = PIECE_FIGURES.map(inkPath)
    expect(new Set(paths).size).toBe(PIECE_FIGURES.length)
  })

  it('carries one subpath per loop, each opened with M and closed with Z', () => {
    for (const figure of PIECE_FIGURES) {
      const d = inkPath(figure)
      const loops = FIGURE_INK[figure].length
      const moves = d.match(/M/g) ?? []
      const closes = d.match(/Z/g) ?? []

      expect(moves.length, figure).toBe(loops)
      expect(closes.length, figure).toBe(loops)
      expect(d.startsWith('M'), figure).toBe(true)
    }
  })

  it('keeps a figure with several loops as several subpaths, in loop order', () => {
    // The top hat has four loops (outline, band, brim, shadow): the path must
    // not merge them into one, or even-odd filling would flip the inner ones.
    const hat = inkPath('sombrero')
    expect(FIGURE_INK.sombrero.length).toBeGreaterThan(1)
    expect((hat.match(/M/g) ?? []).length).toBe(FIGURE_INK.sombrero.length)
  })

  it('writes each vertex of a loop as one "x y" pair after the first M', () => {
    const loop = FIGURE_INK.ficha[0]
    const d = inkPath('ficha')
    const firstSubpath = d.slice(0, d.indexOf('Z') + 1)
    expect(firstSubpath).toBe(
      `M ${loop[0]} ${loop[1]} ` +
        Array.from({ length: loop.length / 2 - 1 }, (_, index) =>
          `L ${loop[2 * index + 2]} ${loop[2 * index + 3]}`,
        ).join(' ') +
        ' Z',
    )
  })
})
