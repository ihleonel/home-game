// The canvas ink helpers the plaque and the badge paint with, checked against the
// recording double: the suite has no canvas, so it asserts what the painter was
// told to draw.

import { describe, expect, it } from 'vitest'
import { PLATE_PALETTE, PLATE_TEXT, paintPlateText, roundedPath } from './canvasInk'
import { RecordingContext } from './recordingContext'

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

describe('roundedPath, the rounded outline of a plate', () => {
  it('traces a rounded rectangle with four corner arcs and closes it', () => {
    const ctx = new RecordingContext()
    roundedPath(ctx as unknown as CanvasRenderingContext2D, { x: 8, y: 8, width: 240, height: 80 }, 40)

    expect(ctx.of('arc')).toHaveLength(4)
    expect(ctx.of('closePath')).toHaveLength(1)
  })
})

describe('paintPlateText, one line of plate text', () => {
  it('writes a label centred, outlined in the dark ink over the role ink', () => {
    const ctx = new RecordingContext()
    const centre = { x: 128, y: 50 }
    paintPlateText(ctx as unknown as CanvasRenderingContext2D, 'TIRAR DADOS', 'button', centre)
    const stroke = ctx.of('strokeText')[0]
    const fill = ctx.of('fillText')[0]

    expect(stroke.text).toBe('TIRAR DADOS')
    expect(stroke.ink).toBe(PLATE_TEXT.button.outlineInk)
    expect(fill.ink).toBe(PLATE_TEXT.button.ink)
    expect(fill.args.slice(0, 2)).toEqual([centre.x, centre.y])
  })

  it('scales the face with the plate on a compact frame', () => {
    const ctx = new RecordingContext()
    paintPlateText(ctx as unknown as CanvasRenderingContext2D, 'TIRAR DADOS', 'button', { x: 0, y: 0 }, undefined, 0.5)
    const size = /(\d+(?:\.\d+)?)px/.exec(ctx.of('fillText')[0].font ?? '')

    expect(Number(size?.[1])).toBe(PLATE_TEXT.button.size * 0.5)
  })

  it('leaves a role without an outline unstroked', () => {
    const ctx = new RecordingContext()
    paintPlateText(ctx as unknown as CanvasRenderingContext2D, 'Tu pieza', 'body', { x: 128, y: 50 })

    expect(ctx.of('strokeText')).toEqual([])
    expect(ctx.of('fillText')[0].ink).toBe(PLATE_TEXT.body.ink)
  })
})

describe('PLATE_TEXT and PLATE_PALETTE, the plate paint kit', () => {
  it('keeps the badge label legible on its gold fill', () => {
    expect(contrast(PLATE_TEXT.body.ink, PLATE_PALETTE.gold)).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps the button and value faces legible on the plaque red', () => {
    expect(contrast(PLATE_TEXT.button.ink, PLATE_PALETTE.red)).toBeGreaterThanOrEqual(3)
    expect(contrast(PLATE_TEXT.value.ink, PLATE_PALETTE.red)).toBeGreaterThanOrEqual(3)
  })

  it('keeps the display face legible on the dark ink', () => {
    expect(contrast(PLATE_TEXT.display.ink, PLATE_PALETTE.ink)).toBeGreaterThanOrEqual(4.5)
  })

  it('gives every display role an outline and keeps the small roles clean', () => {
    expect(PLATE_TEXT.display.outline).toBeGreaterThan(0)
    expect(PLATE_TEXT.title.outline).toBe(0)
    expect(PLATE_TEXT.button.outline).toBeGreaterThan(0)
    expect(PLATE_TEXT.value.outline).toBeGreaterThan(0)
    expect(PLATE_TEXT.body.outline).toBe(0)
    expect(PLATE_TEXT.label.outline).toBe(0)
  })

  it('orders the type scale from the loudest face down to the label', () => {
    expect(PLATE_TEXT.display.size).toBeGreaterThan(PLATE_TEXT.title.size)
    expect(PLATE_TEXT.title.size).toBeGreaterThan(PLATE_TEXT.label.size)
  })
})
