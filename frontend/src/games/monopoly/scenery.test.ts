// The 3D tones of the buildings as pure data: which colour a house or a hotel
// wears. Runs in Node; the scene only places them.

import { describe, expect, it } from 'vitest'
import { GROUP_TONES, buildingColour } from './scenery'

describe('buildingColour, the tones each building wears', () => {
  it('paints a house in its group tone and a hotel in red', () => {
    expect(buildingColour('brown', false)).toBe(GROUP_TONES.brown)
    expect(buildingColour('dark_blue', false)).toBe(GROUP_TONES.dark_blue)
    expect(buildingColour('brown', true)).toBe(GROUP_TONES.red)
  })

  it('falls back to the green house when a space has no group', () => {
    expect(buildingColour(null, false)).toBe(GROUP_TONES.green)
  })
})
