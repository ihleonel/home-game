import { describe, expect, it } from 'vitest'
import type { MonopolyView } from '../view'
import { paintsCanvasHud } from './canvasHud'

const seated = { you: 'seat-1' } as unknown as MonopolyView
const spectator = {} as unknown as MonopolyView

describe('the canvas HUD', () => {
  it('stays out of the canvas when the viewer holds a seat', () => {
    expect(paintsCanvasHud(seated)).toBe(false)
  })

  it('keeps painting in the canvas for a spectator', () => {
    expect(paintsCanvasHud(spectator)).toBe(true)
  })
})
