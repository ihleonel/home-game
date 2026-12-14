// A press on the console's plate, from the scene's coordinates to the model's.
//
// ``surfaceAt`` already decides which plate wins a point, and the atlas paints in
// the order that rule expects. What is missing is the bridge: three reports the
// press as ``uv`` in 0..1 with ``v`` counted **from the bottom**, the canvas and
// the model count ``y`` **from the top**. Get that flip wrong and every plate
// answers a press from its mirror image -- a bug no renderer catches, because the
// picture is right and only the hit is wrong.

import { describe, expect, it } from 'vitest'
import type { ConsoleModel } from '../surface'
import { CONSOLE_SIZE } from '../console'
import { pressedAction, pressedPane, surfaceAtUv, texturePoint } from './consolePick'

/**
 * Two plates that overlap on purpose, so the rule "the last one wins" is decided
 * by this file and not inherited from a layout that happens not to collide.
 */
const MODEL: ConsoleModel = {
  surfaces: [
    { id: 'readout', rect: { x: 0, y: 0, width: 200, height: 200 }, lines: [], actions: [] },
    { id: 'dialog', rect: { x: 100, y: 100, width: 100, height: 100 }, lines: [], actions: [] },
  ],
}

/** The ``uv`` of a texture point, the way three reports a press on a plane. */
function uvOf(x: number, y: number): { x: number; y: number } {
  return { x: x / CONSOLE_SIZE.width, y: 1 - y / CONSOLE_SIZE.height }
}

describe('texturePoint, from the scene to the canvas', () => {
  it('reads the top-left of the texture as the canvas origin', () => {
    // ``v`` is 1 at the top: the corner the model calls (0, 0).
    expect(texturePoint({ x: 0, y: 1 })).toEqual({ x: 0, y: 0 })
  })

  it('flips the vertical axis instead of carrying it through', () => {
    // The middle is the middle either way; the corners are what catch the bug.
    expect(texturePoint({ x: 0.5, y: 0.5 })).toEqual({ x: 512, y: 256 })
    expect(texturePoint({ x: 0, y: 0 })).toEqual({ x: 0, y: CONSOLE_SIZE.height })
  })

  it('reaches the far edge exactly, so the half-open rule still keeps it out', () => {
    // A plate owns ``[x, x + width)``; the very edge belongs to nobody. Rounding
    // it down to the last pixel would hand a press to the wrong neighbour.
    expect(texturePoint({ x: 1, y: 0 })).toEqual({
      x: CONSOLE_SIZE.width,
      y: CONSOLE_SIZE.height,
    })
  })
})

describe('surfaceAtUv, which plate a press lands on', () => {
  it('finds the plate under the press', () => {
    expect(surfaceAtUv(MODEL, uvOf(50, 50))?.id).toBe('readout')
  })

  it('hands the press to the last plate where two overlap', () => {
    // (150, 150) is inside both: the dialog is painted on top, so it takes it.
    expect(surfaceAtUv(MODEL, uvOf(150, 150))?.id).toBe('dialog')
  })

  it('answers no plate over bare table', () => {
    expect(surfaceAtUv(MODEL, uvOf(900, 450))).toBeNull()
  })
})

/**
 * The console with its tabs band open on ``cartera``, plus one action that is
 * not a view, so the resolver is decided here and not by a layout that happens
 * not to collide.
 */
const TABS_MODEL: ConsoleModel = {
  surfaces: [
    {
      id: 'tabs',
      rect: { x: 0, y: 0, width: 1024, height: 64 },
      lines: [],
      actions: [
        { id: 'tablero', label: 'Tablero', enabled: true, rect: { x: 0, y: 0, width: 1024 / 3, height: 64 } },
        { id: 'cartera', label: 'Cartera', enabled: false, rect: { x: 1024 / 3, y: 0, width: 1024 / 3, height: 64 } },
        { id: 'mesa', label: 'Mesa', enabled: true, rect: { x: 2048 / 3, y: 0, width: 1024 / 3, height: 64 } },
      ],
    },
    {
      id: 'actions',
      rect: { x: 720, y: 352, width: 304, height: 160 },
      lines: [],
      actions: [
        { id: 'buy', label: 'Comprar', enabled: true, rect: { x: 730, y: 360, width: 100, height: 40 } },
      ],
    },
  ],
}

describe('pressedPane, which view a press on the printed tabs opens', () => {
  it('opens the view whose tab was pressed', () => {
    expect(pressedPane(TABS_MODEL, uvOf(800, 32))).toBe('mesa')
    expect(pressedPane(TABS_MODEL, uvOf(10, 32))).toBe('tablero')
  })

  it('changes nothing when the press lands on the view already open', () => {
    expect(pressedPane(TABS_MODEL, uvOf(400, 32))).toBeNull()
  })

  it('changes nothing for an action that is not a view', () => {
    expect(pressedPane(TABS_MODEL, uvOf(760, 380))).toBeNull()
  })

  it('changes nothing over bare table', () => {
    expect(pressedPane(TABS_MODEL, uvOf(700, 100))).toBeNull()
  })
})

/** The tabs band plus an actions plate with one enabled option and one dead row. */
const ACTIONS_MODEL: ConsoleModel = {
  surfaces: [
    {
      id: 'tabs',
      rect: { x: 0, y: 0, width: 1024, height: 64 },
      lines: [],
      actions: [
        {
          id: 'tablero',
          label: 'Tablero',
          enabled: true,
          rect: { x: 0, y: 0, width: 1024 / 3, height: 64 },
        },
      ],
    },
    {
      id: 'actions',
      rect: { x: 720, y: 352, width: 304, height: 160 },
      lines: [],
      actions: [
        {
          id: 'roll',
          label: 'Tirá los dados',
          enabled: true,
          rect: { x: 720, y: 352, width: 304, height: 32 },
        },
        {
          id: 'pay_income_tax:percent',
          label: 'Elegí impuesto: percent',
          enabled: true,
          rect: { x: 720, y: 384, width: 304, height: 32 },
        },
        {
          id: 'sell:1',
          label: 'Vendé en Avenida Mediterráneo · +$25',
          enabled: false,
          rect: { x: 720, y: 416, width: 304, height: 32 },
        },
      ],
    },
  ],
}

describe('pressedAction, the action a press on the actions plate submits', () => {
  it('submits a valueless action with a null value', () => {
    expect(pressedAction(ACTIONS_MODEL, uvOf(800, 368))).toEqual({ name: 'roll', value: null })
  })

  it('splits an option into the action name and its value', () => {
    expect(pressedAction(ACTIONS_MODEL, uvOf(800, 400))).toEqual({
      name: 'pay_income_tax',
      value: 'percent',
    })
  })

  it('submits nothing when the row is disabled', () => {
    expect(pressedAction(ACTIONS_MODEL, uvOf(800, 432))).toBeNull()
  })

  it('submits nothing for a press on the tabs or over bare table', () => {
    expect(pressedAction(ACTIONS_MODEL, uvOf(10, 32))).toBeNull()
    expect(pressedAction(ACTIONS_MODEL, uvOf(700, 100))).toBeNull()
  })
})
