// The HUD painter, checked against the recording double: the suite has no
// canvas, so it asserts what the painter was told to draw.

import { describe, expect, it } from 'vitest'
import { RecordingContext } from '../three/recordingContext'
import { paintElement, paintHudScreen } from './hudInk'
import type { HudIcon } from './hudSurface'
import { HUD_PALETTE, HUD_TEXT } from './hudTokens'
import type { HudElement } from './hudSurface'

function paint(element: HudElement): RecordingContext {
  const ctx = new RecordingContext()
  paintElement(ctx as unknown as CanvasRenderingContext2D, element)
  return ctx
}

const PANEL: HudElement = {
  id: 'top',
  kind: 'panel',
  rect: { x: 40, y: 40, width: 1000, height: 120 },
  fill: HUD_PALETTE.paper,
}

const ROLL: HudElement = {
  id: 'roll',
  kind: 'button',
  rect: { x: 340, y: 1500, width: 400, height: 160 },
  text: 'TIRAR DADOS',
  role: 'button',
  fill: HUD_PALETTE.gold,
  enabled: true,
}

describe('paintElement, one HUD piece', () => {
  it('fills a raised panel under the shared shadow and outlines it in the dark ink', () => {
    const ctx = paint(PANEL)
    const fill = ctx.of('fill').find((call) => call.ink === HUD_PALETTE.paper)
    const outline = ctx.of('stroke').find((call) => call.ink === HUD_PALETTE.ink)

    expect(fill?.shadow).toEqual({ colour: HUD_PALETTE.shadow, blur: 14 })
    expect(outline?.shadow).toBeUndefined()
    expect(ctx.of('arc')).toHaveLength(4)
  })

  it('writes a button label centred, outlined in the dark ink over the role fill', () => {
    const ctx = paint(ROLL)
    const stroke = ctx.of('strokeText')[0]
    const fill = ctx.of('fillText')[0]
    const centre = [ROLL.rect.x + ROLL.rect.width / 2, ROLL.rect.y + ROLL.rect.height / 2]

    expect(stroke.text).toBe('TIRAR DADOS')
    expect(stroke.ink).toBe(HUD_TEXT.button.outlineInk)
    expect(fill.ink).toBe(HUD_TEXT.button.ink)
    expect(fill.args.slice(0, 2)).toEqual(centre)
  })

  it('greys a disabled button so the player reads it as dead', () => {
    const ctx = paint({ ...ROLL, enabled: false })

    expect(ctx.of('fill').some((call) => call.ink === HUD_PALETTE.disabled)).toBe(true)
    expect(ctx.of('fill').some((call) => call.ink === HUD_PALETTE.gold)).toBe(false)
  })

  it('marks the active piece with its accent bar', () => {
    const ctx = paint({ ...PANEL, active: true })

    expect(ctx.of('fillRect').some((call) => call.ink === HUD_PALETTE.red)).toBe(true)
  })

  it('draws the icon of a piece without writing any text', () => {
    const ctx = paint({ id: 'dice', kind: 'icon', icon: 'dice', rect: { x: 0, y: 0, width: 64, height: 64 } })

    expect(ctx.of('fillText')).toEqual([])
    expect(ctx.of('fill').length + ctx.of('stroke').length).toBeGreaterThan(0)
  })

  it('scales the face with the piece on a compact frame', () => {
    const ctx = new RecordingContext()
    paintElement(ctx as unknown as CanvasRenderingContext2D, ROLL, 0.5)
    const size = /(\d+(?:\.\d+)?)px/.exec(ctx.of('fillText')[0].font ?? '')

    expect(Number(size?.[1])).toBe(HUD_TEXT.button.size * 0.5)
  })

  it('nudges a pressed piece down by its press offset', () => {
    const still = paint(ROLL).of('fillText')[0].args[1]
    const pressed = paint({ ...ROLL, pressOffset: 6 }).of('fillText')[0].args[1]

    expect(pressed).toBe(still + 6)
  })

  it('draws every icon the model can name, without writing text', () => {
    const icons: HudIcon[] = [
      'coin',
      'dice',
      'board',
      'wallet',
      'table',
      'build',
      'cards',
      'shop',
      'quests',
      'close',
    ]
    for (const icon of icons) {
      const ctx = paint({ id: icon, kind: 'icon', icon, rect: { x: 0, y: 0, width: 64, height: 64 } })
      expect([icon, ctx.of('fill').length + ctx.of('stroke').length > 0]).toEqual([icon, true])
      expect([icon, ctx.of('fillText').length]).toEqual([icon, 0])
    }
  })

  it('gives an enabled button its glossy crown and foot', () => {
    const ctx = paint(ROLL)

    expect(ctx.of('fill').some((call) => call.ink === HUD_PALETTE.highlight)).toBe(true)
    expect(ctx.of('fill').some((call) => call.ink === HUD_PALETTE.shade)).toBe(true)
  })

  it('hangs a tail under a bubble', () => {
    const ctx = paint({
      id: 'turn',
      kind: 'bubble',
      rect: { x: 120, y: 188, width: 840, height: 150 },
      text: '¡Tu turno!',
      role: 'title',
    })

    expect(ctx.of('closePath').length).toBeGreaterThanOrEqual(2)
  })

  it('puts the coin at the left of a bar and the amount beside it', () => {
    const ctx = paint({
      id: 'cash',
      kind: 'bar',
      rect: { x: 184, y: 52, width: 560, height: 84 },
      text: '$1.500',
      role: 'value',
      icon: 'coin',
    })
    const coin = ctx.of('arc').find((call) => Math.abs((call.args[4] ?? 0) - Math.PI * 2) < 1e-6)
    const amount = ctx.of('fillText')[0]

    expect(coin).toBeDefined()
    expect(coin?.args[0]).toBeLessThan(amount.args[0])
  })

  it('paints every element of the screen in the order the model lists them', () => {
    const ctx = new RecordingContext()
    paintHudScreen(ctx as unknown as CanvasRenderingContext2D, {
      elements: [ROLL, { ...ROLL, id: 'build', text: 'CONSTRUIR', fill: HUD_PALETTE.green }],
    })

    expect(ctx.texts()).toEqual(['TIRAR DADOS', 'CONSTRUIR'])
  })
})
