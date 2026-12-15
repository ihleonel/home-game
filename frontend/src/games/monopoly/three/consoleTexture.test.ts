// The console's atlas, checked against the double: the plates of one console
// are painted into one canvas, so what this file pins is **order**. The pointer
// resolves against the same rects (``surfaceAt`` walks the model backwards), and
// the paint has to agree: the last plate of the model is the one drawn on top.

import { describe, expect, it } from 'vitest'
import { CONSOLE_SIZE, DETAIL_RECT, READOUT_RECT } from '../console'
import type { ConsoleModel } from '../surface'
import { PLATE_PAPER } from './consoleInk'
import { paintConsole } from './consoleTexture'
import { RecordingContext } from './recordingContext'

const MODEL: ConsoleModel = {
  surfaces: [
    { id: 'readout', rect: READOUT_RECT, lines: [{ text: 'Turno de Ana', role: 'title' }], actions: [] },
    { id: 'detail', rect: DETAIL_RECT, lines: [{ text: 'Avenida Mediterráneo', role: 'title' }], actions: [] },
  ],
}

/** Paint a console model into a recording context, the way the texture will. */
function paint(model: ConsoleModel = MODEL): RecordingContext {
  const ctx = new RecordingContext()
  paintConsole(ctx as unknown as CanvasRenderingContext2D, model)
  return ctx
}

describe('paintConsole, the plates of one console', () => {
  it('clears the whole atlas first, so a repaint leaves no plate behind', () => {
    const ctx = paint()

    expect(ctx.calls[0].op).toBe('clearRect')
    expect(ctx.calls[0].args).toEqual([0, 0, CONSOLE_SIZE.width, CONSOLE_SIZE.height])
  })

  it('paints the plates in the order of the model, last on top', () => {
    const ctx = paint()

    // The premise of the rule, asserted so the test cannot pass on a model whose
    // plates stopped overlapping.
    expect(READOUT_RECT.x + READOUT_RECT.width).toBeGreaterThan(DETAIL_RECT.x)

    const papers = ctx
      .of('fillRect')
      .filter((call) => call.ink === PLATE_PAPER)
      .map((call) => call.args)
    expect(papers).toEqual([
      [0, 0, CONSOLE_SIZE.width, CONSOLE_SIZE.height],
      [READOUT_RECT.x, READOUT_RECT.y, READOUT_RECT.width, READOUT_RECT.height],
      [DETAIL_RECT.x, DETAIL_RECT.y, DETAIL_RECT.width, DETAIL_RECT.height],
    ])
  })

  it('writes the lines of every plate, in the same order', () => {
    expect(paint().texts()).toEqual(['Turno de Ana', 'Avenida Mediterráneo'])
  })

  it('clears and paints nothing else for a console with no plates', () => {
    const ctx = paint({ surfaces: [] })

    expect(ctx.of('clearRect')).toHaveLength(1)
    expect(ctx.of('fillText')).toEqual([])
  })
})
