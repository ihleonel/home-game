import { describe, expect, it } from 'vitest'
import { HUD_PALETTE } from '../hud/hudTokens'
import { RecordingContext } from './recordingContext'
import { PLAQUE_SIZE, paintPlaque } from './plaqueTexture'

describe('paintPlaque, the board wordmark', () => {
  it('paints the red plaque with the white wordmark centred', () => {
    const ctx = new RecordingContext()
    paintPlaque(ctx as unknown as CanvasRenderingContext2D)
    const word = ctx.of('fillText')[0]

    expect(ctx.of('fill').some((call) => call.ink === HUD_PALETTE.red)).toBe(true)
    expect(word?.text).toBe('MONOPOLY')
    expect(word?.ink).toBe('#ffffff')
    expect(word?.args.slice(0, 2)).toEqual([PLAQUE_SIZE.width / 2, PLAQUE_SIZE.height / 2 + 4])
  })
})
