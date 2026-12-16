/**
 * The canvas ink the board's painted textures share: the rounded outline, one
 * line of outlined plate text, and the few palette, type and font values they
 * draw with (S3 of ``monopoly-spectator-board.md``: no font, image or texture
 * file ships).
 *
 * Pure and Node-testable. The values are the ones the plaque and the badge have
 * always drawn with; they are kept byte-identical.
 */

export const PLATE_PALETTE = {
  ink: '#3a2412',
  inkSoft: '#6b4e30',
  red: '#dc3124',
  gold: '#ffc93c',
  white: '#ffffff',
} as const

/** The faces of plate text: size, weight, fill ink and the outline a display line wears. */
export type PlateTextRole = 'display' | 'title' | 'button' | 'value' | 'body' | 'label'

export const PLATE_TEXT: Readonly<
  Record<
    PlateTextRole,
    { size: number; weight: number; ink: string; outline: number; outlineInk: string }
  >
> = {
  display: { size: 96, weight: 900, ink: PLATE_PALETTE.gold, outline: 10, outlineInk: PLATE_PALETTE.ink },
  title: { size: 44, weight: 800, ink: PLATE_PALETTE.ink, outline: 0, outlineInk: PLATE_PALETTE.ink },
  button: { size: 40, weight: 800, ink: PLATE_PALETTE.white, outline: 6, outlineInk: PLATE_PALETTE.ink },
  value: { size: 36, weight: 800, ink: PLATE_PALETTE.white, outline: 5, outlineInk: PLATE_PALETTE.ink },
  body: { size: 28, weight: 600, ink: PLATE_PALETTE.ink, outline: 0, outlineInk: PLATE_PALETTE.ink },
  label: { size: 24, weight: 700, ink: PLATE_PALETTE.inkSoft, outline: 0, outlineInk: PLATE_PALETTE.ink },
}

/** The system stack every plate line is drawn with (S3: no bundled font). */
export const PLATE_FONT_STACK = 'system-ui, sans-serif'

/** A rectangle on the canvas, in pixels. */
export type PlateRect = { x: number; y: number; width: number; height: number }

/** Trace a rounded rectangle as the current path, using only arc and line ops. */
export function roundedPath(ctx: CanvasRenderingContext2D, rect: PlateRect, radius: number): void {
  const r = Math.min(radius, rect.width / 2, rect.height / 2)
  const { x, y, width, height } = rect
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.arc(x + width - r, y + r, r, -Math.PI / 2, 0)
  ctx.lineTo(x + width, y + height - r)
  ctx.arc(x + width - r, y + height - r, r, 0, Math.PI / 2)
  ctx.lineTo(x + r, y + height)
  ctx.arc(x + r, y + height - r, r, Math.PI / 2, Math.PI)
  ctx.lineTo(x, y + r)
  ctx.arc(x + r, y + r, r, Math.PI, (Math.PI * 3) / 2)
  ctx.closePath()
}

/** Draw one line of plate text centred on a point, outlined when its role asks for it. */
export function paintPlateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  role: PlateTextRole,
  centre: { x: number; y: number },
  maxWidth?: number,
  scale = 1,
): void {
  const face = PLATE_TEXT[role]
  ctx.font = `${face.weight} ${face.size * scale}px ${PLATE_FONT_STACK}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (face.outline > 0) {
    ctx.lineWidth = face.outline * scale
    ctx.lineJoin = 'round'
    ctx.strokeStyle = face.outlineInk
    ctx.strokeText(text, centre.x, centre.y, maxWidth)
  }
  ctx.fillStyle = face.ink
  ctx.fillText(text, centre.x, centre.y, maxWidth)
}
