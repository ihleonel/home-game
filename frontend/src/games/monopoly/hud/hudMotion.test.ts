import { describe, expect, it } from 'vitest'
import { bounceCurve, popupRise } from './hudMotion'

describe('hudMotion, the HUD animation curves', () => {
  it('bounces up and back down once over its duration', () => {
    expect(bounceCurve(0, 160)).toBeCloseTo(0, 6)
    expect(bounceCurve(80, 160)).toBeCloseTo(1, 6)
    expect(bounceCurve(160, 160)).toBeCloseTo(0, 6)
  })

  it('clamps past its ends so a late frame never overshoots', () => {
    expect(bounceCurve(-50, 160)).toBeCloseTo(0, 6)
    expect(bounceCurve(500, 160)).toBeCloseTo(0, 6)
    expect(bounceCurve(10, 0)).toBe(0)
  })

  it('rises linearly from 0 to 1 and stays there', () => {
    expect(popupRise(0, 900)).toBe(0)
    expect(popupRise(450, 900)).toBeCloseTo(0.5, 6)
    expect(popupRise(900, 900)).toBe(1)
    expect(popupRise(2000, 900)).toBe(1)
    expect(popupRise(10, 0)).toBe(1)
  })
})
