import { describe, expect, it } from 'vitest'
import { HUD_PALETTE, HUD_SHAPE, HUD_TEXT } from './hudTokens'

/** The relative luminance of one sRGB channel, as WCAG defines it. */
function channel(value: number): number {
  const s = value / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

/** The contrast ratio between two hex colours, computed independently of the tokens. */
function contrast(foreground: string, background: string): number {
  const luminance = (hex: string): number => {
    const clean = hex.replace('#', '')
    const [r, g, b] = [0, 2, 4].map((at) => parseInt(clean.slice(at, at + 2), 16))
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
  }
  const [high, low] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (high + 0.05) / (low + 0.05)
}

describe('hudTokens, the HUD paint kit', () => {
  it('keeps small text legible on the paper and large text on the bright fills', () => {
    expect(contrast(HUD_TEXT.body.ink, HUD_PALETTE.paper)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HUD_TEXT.label.ink, HUD_PALETTE.paper)).toBeGreaterThanOrEqual(4.5)
    for (const fill of [HUD_PALETTE.red, HUD_PALETTE.blue, HUD_PALETTE.green]) {
      expect(contrast(HUD_TEXT.button.ink, fill)).toBeGreaterThanOrEqual(3)
    }
    expect(contrast(HUD_TEXT.display.ink, HUD_PALETTE.ink)).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps every HUD ink legible on the fills the screen uses', () => {
    expect(contrast(HUD_TEXT.body.ink, HUD_PALETTE.panel)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HUD_TEXT.body.ink, HUD_PALETTE.gold)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(HUD_TEXT.value.ink, HUD_PALETTE.red)).toBeGreaterThanOrEqual(3)
  })

  it('gives every display role an outline and keeps the small roles clean', () => {
    expect(HUD_TEXT.display.outline).toBeGreaterThan(0)
    expect(HUD_TEXT.title.outline).toBe(0)
    expect(HUD_TEXT.button.outline).toBeGreaterThan(0)
    expect(HUD_TEXT.value.outline).toBeGreaterThan(0)
    expect(HUD_TEXT.body.outline).toBe(0)
    expect(HUD_TEXT.label.outline).toBe(0)
  })

  it('orders the type scale from the loudest face down to the label', () => {
    expect(HUD_TEXT.display.size).toBeGreaterThan(HUD_TEXT.title.size)
    expect(HUD_TEXT.title.size).toBeGreaterThan(HUD_TEXT.label.size)
  })

  it('hangs the raised pieces from one shared shadow token', () => {
    expect(HUD_SHAPE.shadow.colour).toBe(HUD_PALETTE.shadow)
    expect(HUD_SHAPE.shadow.offsetY).toBeGreaterThan(0)
    expect(HUD_SHAPE.radius).toBeGreaterThan(HUD_SHAPE.radiusSmall)
  })
})
