// The console is printed on the table: one canvas texture holds every plate,
// and the pointer is resolved against the same rects the painter used. This is
// the only hit-test the scene needs, and it runs in Node.

import { describe, expect, it } from 'vitest'
import { surfaceAt } from './surface'
import type { Surface } from './surface'

const plate = (
  id: Surface['id'],
  x: number,
  y: number,
  width: number,
  height: number,
): Surface => ({ id, rect: { x, y, width, height }, lines: [], actions: [] })

describe('surfaceAt', () => {
  it('returns the surface whose rect holds the point', () => {
    const readout = plate('readout', 0, 0, 100, 50)

    expect(surfaceAt({ surfaces: [readout] }, { x: 10, y: 10 })).toBe(readout)
  })

  it('returns null outside every rect', () => {
    expect(
      surfaceAt({ surfaces: [plate('readout', 0, 0, 100, 50)] }, { x: 101, y: 10 }),
    ).toBeNull()
  })

  it('keeps the left and top edges inside and the right and bottom edges outside', () => {
    const readout = plate('readout', 10, 20, 100, 50)
    const model = { surfaces: [readout] }

    expect(surfaceAt(model, { x: 10, y: 20 })).toBe(readout)
    expect(surfaceAt(model, { x: 109.9, y: 69.9 })).toBe(readout)
    expect(surfaceAt(model, { x: 110, y: 20 })).toBeNull()
    expect(surfaceAt(model, { x: 10, y: 70 })).toBeNull()
  })

  it('returns the last of the overlapping surfaces, the one painted on top', () => {
    const below = plate('readout', 0, 0, 100, 50)
    const above = plate('actions', 20, 10, 100, 50)

    expect(surfaceAt({ surfaces: [below, above] }, { x: 30, y: 20 })).toBe(above)
  })

  it('falls through to the surface below when the point leaves the one on top', () => {
    const below = plate('readout', 0, 0, 100, 50)
    const above = plate('actions', 20, 10, 30, 20)

    expect(surfaceAt({ surfaces: [below, above] }, { x: 80, y: 40 })).toBe(below)
  })
})
