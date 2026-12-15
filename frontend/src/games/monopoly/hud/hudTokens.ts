/**
 * The HUD's paint kit: palette, type scale, shape and shadow tokens (T1 of
 * ``monopoly-go-look.md``).
 *
 * Pure and Node-testable so the painter, the HUD layer and the mirror read the
 * same numbers (S4). The palette is the bright "candy" look of the reference:
 * warm cream paper, thick dark outlines, saturated accents and soft shadows,
 * all drawn in canvas -- no font, image or texture file ships (S3).
 */

export const HUD_PALETTE = {
  paper: '#fdeecb',
  panel: '#fff3d9',
  ink: '#3a2412',
  inkSoft: '#6b4e30',
  red: '#dc3124',
  orange: '#ff9f1c',
  gold: '#ffc93c',
  green: '#26a83c',
  blue: '#3d63e6',
  white: '#ffffff',
  shadow: 'rgba(0, 0, 0, 0.28)',
  highlight: 'rgba(255, 255, 255, 0.35)',
  shade: 'rgba(0, 0, 0, 0.16)',
  goldLight: '#ffe28a',
  goldDeep: '#e0a51c',
  disabled: '#b9ad9a',
} as const

/** The faces of the HUD: size, weight, fill ink and the outline a display line wears. */
export type HudTextRole = 'display' | 'title' | 'button' | 'value' | 'body' | 'label'

export const HUD_TEXT: Readonly<
  Record<
    HudTextRole,
    { size: number; weight: number; ink: string; outline: number; outlineInk: string }
  >
> = {
  display: { size: 96, weight: 900, ink: HUD_PALETTE.gold, outline: 10, outlineInk: HUD_PALETTE.ink },
  title: { size: 44, weight: 800, ink: HUD_PALETTE.ink, outline: 0, outlineInk: HUD_PALETTE.ink },
  button: { size: 40, weight: 800, ink: HUD_PALETTE.white, outline: 6, outlineInk: HUD_PALETTE.ink },
  value: { size: 36, weight: 800, ink: HUD_PALETTE.white, outline: 5, outlineInk: HUD_PALETTE.ink },
  body: { size: 28, weight: 600, ink: HUD_PALETTE.ink, outline: 0, outlineInk: HUD_PALETTE.ink },
  label: { size: 24, weight: 700, ink: HUD_PALETTE.inkSoft, outline: 0, outlineInk: HUD_PALETTE.ink },
}

/** The system stack every HUD line is drawn with (S3: no bundled font). */
export const HUD_FONT_STACK = 'system-ui, sans-serif'

/** The HUD's geometry: rounded corners, outline and the drop shadow under every raised piece. */
export const HUD_SHAPE = {
  radius: 28,
  radiusSmall: 16,
  outline: 5,
  relief: 10,
  shadow: { colour: HUD_PALETTE.shadow, blur: 14, offsetY: 8 },
} as const
