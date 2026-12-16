/**
 * The 3D tones of the board's houses and hotels as pure data (T6-T8 of
 * ``monopoly-go-look.md``): which colour a building wears on its space.
 *
 * Deterministic and free of ``three`` so the suite can pin it in Node (S4).
 */

import type { ColorGroup } from './board'

/**
 * The eight colour groups, in bright tones of the HUD palette family (S3).
 * The printed cells keep their own band colours; these dress the 3D houses.
 */
export const GROUP_TONES: Readonly<Record<ColorGroup, string>> = {
  brown: '#8a5a2e',
  light_blue: '#6cc4e8',
  pink: '#e0559a',
  orange: '#f08a24',
  red: '#d93a32',
  yellow: '#f2c11c',
  green: '#2f9e5b',
  dark_blue: '#2a56b0',
}

/** The tone one building wears: a house takes its group's tone, a hotel is red. */
export function buildingColour(group: ColorGroup | null, hotel: boolean): string {
  if (hotel) return GROUP_TONES.red
  return group === null ? GROUP_TONES.green : GROUP_TONES[group]
}
