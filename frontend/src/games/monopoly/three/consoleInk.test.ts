// The console's painter, checked against the double: the suite is Node with no
// canvas, so what it can say is what the painter was *told* to draw. The plate's
// content is ``console.ts``'s; this file only asserts that the painter puts that
// content inside the rect the hit test already uses.

import { describe, expect, it } from 'vitest'
import type { Surface } from '../surface'
import { PLATE_INK, PLATE_PADDING, PLATE_PAPER, PLATE_SOFT, paintSurface } from './consoleInk'
import { RecordingContext } from './recordingContext'

const RECT = { x: 40, y: 20, width: 400, height: 180 }

const PLATE: Surface = {
  id: 'readout',
  rect: RECT,
  lines: [
    { text: 'Turno de Ana', role: 'title' },
    { text: 'Última tirada: 3 y 5', role: 'body' },
    { text: 'Precio', role: 'label' },
  ],
  actions: [],
}

/** Paint a plate into a recording context, the way the atlas will. */
function paint(plate: Surface = PLATE): RecordingContext {
  const ctx = new RecordingContext()
  paintSurface(ctx as unknown as CanvasRenderingContext2D, plate)
  return ctx
}

/** The font size the painter asked for, in pixels, for one line of text. */
function faceOf(ctx: RecordingContext, text: string): number {
  const call = ctx.of('fillText').find((candidate) => candidate.text === text)
  const size = /(\d+(?:\.\d+)?)px/.exec(call?.font ?? '')
  return size === null ? 0 : Number(size[1])
}

describe('paintSurface, one plate of the console', () => {
  it('clears the plate before painting, so a reused canvas keeps no stale ink', () => {
    const ctx = paint()

    expect(ctx.calls[0].op).toBe('clearRect')
    expect(ctx.calls[0].args).toEqual([RECT.x, RECT.y, RECT.width, RECT.height])
  })

  it('paints the plate on its own rect, in the console paper', () => {
    const paper = paint()
      .of('fillRect')
      .filter((call) => call.ink === PLATE_PAPER)

    expect(paper).toHaveLength(1)
    expect(paper[0].args).toEqual([RECT.x, RECT.y, RECT.width, RECT.height])
  })

  it('writes every line of the plate, in the order the model lists them', () => {
    expect(paint().texts()).toEqual(['Turno de Ana', 'Última tirada: 3 y 5', 'Precio'])
  })

  it('gives the title a larger face than the body, so the hierarchy survives the paint', () => {
    const ctx = paint()

    expect(faceOf(ctx, 'Turno de Ana')).toBeGreaterThan(faceOf(ctx, 'Última tirada: 3 y 5'))
    expect(faceOf(ctx, 'Última tirada: 3 y 5')).toBeGreaterThan(0)
  })

  it('paints the label in a softer ink and the body in the plate ink', () => {
    const ctx = paint()

    const label = ctx.of('fillText').find((call) => call.text === 'Precio')
    const body = ctx.of('fillText').find((call) => call.text === 'Última tirada: 3 y 5')
    expect(label?.ink).toBe(PLATE_SOFT)
    expect(body?.ink).toBe(PLATE_INK)
  })

  it('keeps every line inside the plate, inset by its padding', () => {
    const left = RECT.x + PLATE_PADDING
    const top = RECT.y + PLATE_PADDING
    const bottom = RECT.y + RECT.height - PLATE_PADDING

    for (const call of paint().of('fillText')) {
      const [x, y] = call.args
      expect(x).toBe(left)
      expect(y).toBeGreaterThanOrEqual(top)
      expect(y).toBeLessThanOrEqual(bottom)
    }
  })

  it('paints nothing at all for a plate with no lines', () => {
    const ctx = paint({ id: 'readout', rect: RECT, lines: [], actions: [] })

    expect(ctx.of('fillText')).toEqual([])
  })
})

/** A plate whose only content is pressable zones, the way the tabs band is. */
const TABS_PLATE: Surface = {
  id: 'tabs',
  rect: { x: 0, y: 0, width: 600, height: 64 },
  lines: [],
  actions: [
    { id: 'tablero', label: 'Tablero', enabled: false, rect: { x: 0, y: 0, width: 200, height: 64 } },
    { id: 'cartera', label: 'Cartera', enabled: true, rect: { x: 200, y: 0, width: 200, height: 64 } },
    { id: 'mesa', label: 'Mesa', enabled: true, rect: { x: 400, y: 0, width: 200, height: 64 } },
  ],
}

describe('paintSurface, the pressable zones of a plate', () => {
  it('writes every action label, in the order the model lists them', () => {
    expect(paint(TABS_PLATE).texts()).toEqual(['Tablero', 'Cartera', 'Mesa'])
  })

  it('centres each label inside its own action rect', () => {
    const ctx = paint(TABS_PLATE)

    for (const action of TABS_PLATE.actions) {
      const call = ctx.of('fillText').find((candidate) => candidate.text === action.label)
      expect(call?.args[0]).toBe(action.rect.x + action.rect.width / 2)
      expect(call?.args[1]).toBe(action.rect.y + action.rect.height / 2)
    }
  })

  it('gives an enabled action the plate ink and a disabled one the softer ink', () => {
    const ctx = paint(TABS_PLATE)
    const inkOf = (text: string) => ctx.of('fillText').find((call) => call.text === text)?.ink

    expect(inkOf('Cartera')).toBe(PLATE_INK)
    expect(inkOf('Tablero')).toBe(PLATE_SOFT)
  })

  it('paints the box of every action inside its own rect, in the plate paper', () => {
    const ctx = paint(TABS_PLATE)

    for (const action of TABS_PLATE.actions) {
      const box = [action.rect.x, action.rect.y, action.rect.width, action.rect.height]
      expect(
        ctx.of('fillRect').some((call) => call.ink === PLATE_PAPER && call.args.join() === box.join()),
      ).toBe(true)
      expect(ctx.of('strokeRect').some((call) => call.args.join() === box.join())).toBe(true)
    }
  })

  it('draws the actions after the plate lines, so a line never lands over a button', () => {
    const withLine: Surface = { ...TABS_PLATE, lines: [{ text: 'Turno de Ana', role: 'title' }] }

    expect(paint(withLine).texts()).toEqual(['Turno de Ana', 'Tablero', 'Cartera', 'Mesa'])
  })
})
