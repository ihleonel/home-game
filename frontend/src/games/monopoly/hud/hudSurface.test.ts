// The HUD as pure data: hit testing and the pointer bridge. Runs in Node, like
// the console surface it mirrors.

import { describe, expect, it } from 'vitest'
import { HUD_SCREEN, hudAt, hudPoint } from './hudSurface'
import type { HudElement, HudScreen } from './hudSurface'

const button = (id: string, x: number, y: number, width: number, height: number): HudElement => ({
  id,
  kind: 'button',
  rect: { x, y, width, height },
})

describe('hudAt, which HUD element a press lands on', () => {
  it('returns the element whose rect holds the point', () => {
    const roll = button('roll', 0, 0, 100, 50)

    expect(hudAt({ elements: [roll] }, { x: 10, y: 10 })).toBe(roll)
  })

  it('keeps the left and top edges inside and the right and bottom edges outside', () => {
    const roll = button('roll', 10, 20, 100, 50)
    const screen: HudScreen = { elements: [roll] }

    expect(hudAt(screen, { x: 10, y: 20 })).toBe(roll)
    expect(hudAt(screen, { x: 109.9, y: 69.9 })).toBe(roll)
    expect(hudAt(screen, { x: 110, y: 20 })).toBeNull()
    expect(hudAt(screen, { x: 10, y: 70 })).toBeNull()
  })

  it('returns the last of the overlapping elements, the one painted on top', () => {
    const below = button('panel', 0, 0, 100, 50)
    const above = button('roll', 20, 10, 100, 50)

    expect(hudAt({ elements: [below, above] }, { x: 30, y: 20 })).toBe(above)
  })

  it('returns null over bare screen', () => {
    expect(hudAt({ elements: [button('roll', 0, 0, 100, 50)] }, { x: 900, y: 1800 })).toBeNull()
  })
})

describe('hudPoint, from the drawn canvas to the virtual screen', () => {
  it('scales a pointer by the canvas it was drawn into', () => {
    expect(HUD_SCREEN).toEqual({ width: 1080, height: 1920 })
    expect(hudPoint({ x: 270, y: 480 }, { width: 540, height: 960 })).toEqual({ x: 540, y: 960 })
    expect(hudPoint({ x: 1080, y: 1920 }, { width: 1080, height: 1920 })).toEqual({
      x: 1080,
      y: 1920,
    })
  })
})
