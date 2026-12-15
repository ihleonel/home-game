/**
 * The HUD painted on a 2D context (T3 of ``monopoly-go-look.md``).
 *
 * It decides nothing about content: it receives the ``HudElement`` that
 * ``hudSurface`` built and draws it inside its own rect. Rounded pieces carry
 * the shared shadow and a thick dark outline, the label is centred with its
 * dark outline over the role ink, and icons are drawn with paths so no image
 * file ships (S3).
 */

import { HUD_FONT_STACK, HUD_PALETTE, HUD_SHAPE, HUD_TEXT } from './hudTokens'
import type { HudTextRole } from './hudTokens'
import type { HudElement, HudElementKind, HudIcon, HudRect, HudScreen } from './hudSurface'

/** The fill of a piece the player cannot press. */
const DISABLED_FILL = HUD_PALETTE.disabled

/** The face a kind wears when the model did not name one. */
const KIND_ROLE: Record<HudElementKind, HudTextRole> = {
  panel: 'body',
  button: 'button',
  bar: 'value',
  bubble: 'body',
  icon: 'label',
  badge: 'value',
}

/** Trace a rounded rectangle as the current path, using only arc and line ops. */
export function roundedPath(ctx: CanvasRenderingContext2D, rect: HudRect, radius: number): void {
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

/** Draw one line of HUD text centred on a point, outlined when its role asks for it. */
export function paintHudText(
  ctx: CanvasRenderingContext2D,
  text: string,
  role: HudTextRole,
  centre: { x: number; y: number },
  maxWidth?: number,
  scale = 1,
): void {
  const face = HUD_TEXT[role]
  ctx.font = `${face.weight} ${face.size * scale}px ${HUD_FONT_STACK}`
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

/** One icon's path drawing, in the ink the caller hands it. */
type IconDrawer = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  ink: string,
) => void

const ICON_DRAWERS: Record<HudIcon, IconDrawer> = {
  coin(ctx, cx, cy, s, ink) {
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.arc(cx, cy, s, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = HUD_PALETTE.paper
    ctx.lineWidth = s * 0.22
    ctx.beginPath()
    ctx.arc(cx, cy, s * 0.62, 0, Math.PI * 2)
    ctx.stroke()
  },
  dice(ctx, cx, cy, s, ink) {
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.rect(cx - s, cy - s, s * 2, s * 2)
    ctx.fill()
    ctx.fillStyle = HUD_PALETTE.paper
    for (const [dx, dy] of [[-0.4, -0.4], [0, 0], [0.4, 0.4]] as const) {
      ctx.beginPath()
      ctx.arc(cx + dx * s, cy + dy * s, s * 0.18, 0, Math.PI * 2)
      ctx.fill()
    }
  },
  board(ctx, cx, cy, s, ink) {
    ctx.strokeStyle = ink
    ctx.lineWidth = s * 0.2
    ctx.beginPath()
    ctx.rect(cx - s, cy - s, s * 2, s * 2)
    ctx.stroke()
    ctx.fillStyle = ink
    for (const [dx, dy] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]] as const) {
      ctx.beginPath()
      ctx.arc(cx + dx * s, cy + dy * s, s * 0.16, 0, Math.PI * 2)
      ctx.fill()
    }
  },
  wallet(ctx, cx, cy, s, ink) {
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.rect(cx - s, cy - s * 0.7, s * 2, s * 1.4)
    ctx.fill()
    ctx.fillStyle = HUD_PALETTE.paper
    ctx.beginPath()
    ctx.rect(cx - s * 0.2, cy - s * 0.3, s, s * 0.6)
    ctx.fill()
  },
  table(ctx, cx, cy, s, ink) {
    ctx.strokeStyle = ink
    ctx.lineWidth = s * 0.22
    ctx.beginPath()
    ctx.arc(cx, cy, s, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(cx - s, cy)
    ctx.lineTo(cx + s, cy)
    ctx.stroke()
  },
  build(ctx, cx, cy, s, ink) {
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.moveTo(cx, cy - s)
    ctx.lineTo(cx + s, cy - s * 0.1)
    ctx.lineTo(cx - s, cy - s * 0.1)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.rect(cx - s * 0.7, cy - s * 0.1, s * 1.4, s * 1.1)
    ctx.fill()
  },
  cards(ctx, cx, cy, s, ink) {
    ctx.strokeStyle = ink
    ctx.lineWidth = s * 0.2
    ctx.beginPath()
    ctx.rect(cx - s * 0.9, cy - s * 0.8, s * 1.2, s * 1.6)
    ctx.stroke()
    ctx.beginPath()
    ctx.rect(cx - s * 0.2, cy - s, s * 1.2, s * 1.6)
    ctx.stroke()
  },
  shop(ctx, cx, cy, s, ink) {
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.rect(cx - s, cy - s * 0.4, s * 2, s * 1.4)
    ctx.fill()
    ctx.fillStyle = HUD_PALETTE.paper
    for (const dx of [-0.6, 0, 0.6] as const) {
      ctx.beginPath()
      ctx.rect(cx + dx * s - s * 0.18, cy - s, s * 0.36, s * 0.6)
      ctx.fill()
    }
  },
  quests(ctx, cx, cy, s, ink) {
    ctx.strokeStyle = ink
    ctx.lineWidth = s * 0.26
    ctx.beginPath()
    ctx.moveTo(cx - s * 0.8, cy)
    ctx.lineTo(cx - s * 0.15, cy + s * 0.6)
    ctx.lineTo(cx + s * 0.9, cy - s * 0.7)
    ctx.stroke()
  },
  close(ctx, cx, cy, s, ink) {
    ctx.strokeStyle = ink
    ctx.lineWidth = s * 0.26
    ctx.beginPath()
    ctx.moveTo(cx - s, cy - s)
    ctx.lineTo(cx + s, cy + s)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(cx + s, cy - s)
    ctx.lineTo(cx - s, cy + s)
    ctx.stroke()
  },
}

/** Paint one HUD piece inside its own rect. */
export function paintElement(
  ctx: CanvasRenderingContext2D,
  element: HudElement,
  scale = 1,
): void {
  const rect = { ...element.rect, y: element.rect.y + (element.pressOffset ?? 0) }
  const disabled = element.enabled === false
  const fill = disabled ? DISABLED_FILL : (element.fill ?? HUD_PALETTE.panel)
  const round = element.circle === true
  const radius = round
    ? Math.min(rect.width, rect.height) / 2
    : element.kind === 'badge' || element.kind === 'bar'
      ? HUD_SHAPE.radiusSmall
      : HUD_SHAPE.radius
  const shadow = HUD_SHAPE.shadow
  ctx.shadowColor = shadow.colour
  ctx.shadowBlur = shadow.blur
  ctx.shadowOffsetY = shadow.offsetY
  roundedPath(ctx, rect, radius)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0
  const glossy = element.kind === 'button' && !disabled
  if (glossy) {
    // Volume: a light crown on top and a darker foot below, before the outline.
    if (round) {
      ctx.beginPath()
      ctx.arc(
        rect.x + rect.width / 2,
        rect.y + rect.height * 0.34,
        rect.width * 0.29,
        0,
        Math.PI * 2,
      )
      ctx.fillStyle = HUD_PALETTE.highlight
      ctx.fill()
    } else {
      const crown = {
        x: rect.x + rect.width * 0.08,
        y: rect.y + rect.height * 0.08,
        width: rect.width * 0.84,
        height: rect.height * 0.4,
      }
      roundedPath(ctx, crown, Math.min(radius * 0.9, crown.height / 2))
      ctx.fillStyle = HUD_PALETTE.highlight
      ctx.fill()
      const foot = {
        x: rect.x + rect.width * 0.1,
        y: rect.y + rect.height * 0.75,
        width: rect.width * 0.8,
        height: rect.height * 0.16,
      }
      roundedPath(ctx, foot, Math.min(radius * 0.5, foot.height / 2))
      ctx.fillStyle = HUD_PALETTE.shade
      ctx.fill()
    }
    roundedPath(ctx, rect, radius)
  }
  ctx.lineWidth = HUD_SHAPE.outline * scale
  ctx.strokeStyle = HUD_PALETTE.ink
  ctx.stroke()
  if (element.kind === 'bubble') {
    const midX = rect.x + rect.width / 2
    const span = rect.height * 0.12
    const depth = rect.height * 0.16
    ctx.beginPath()
    ctx.moveTo(midX - span, rect.y + rect.height - 1)
    ctx.lineTo(midX + span, rect.y + rect.height - 1)
    ctx.lineTo(midX, rect.y + rect.height + depth)
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
    ctx.strokeStyle = HUD_PALETTE.ink
    ctx.lineWidth = HUD_SHAPE.outline * scale
    ctx.stroke()
  }
  if (element.active === true) {
    ctx.fillStyle = HUD_PALETTE.red
    ctx.fillRect(rect.x + rect.width * 0.25, rect.y + rect.height - 6, rect.width * 0.5, 6)
  }
  const withIcon = element.icon !== undefined
  const barWithIcon = element.kind === 'bar' && withIcon && element.text !== undefined
  if (element.text !== undefined) {
    const role = element.role ?? KIND_ROLE[element.kind]
    paintHudText(
      ctx,
      element.text,
      role,
      {
        x: rect.x + rect.width * (barWithIcon ? 0.57 : 0.5),
        y: rect.y + rect.height * (withIcon && !barWithIcon ? 0.68 : 0.5),
      },
      rect.width - 28,
      scale,
    )
  }
  if (element.icon !== undefined) {
    const size =
      Math.min(rect.width, rect.height) *
      (barWithIcon ? 0.3 : element.text === undefined ? 0.32 : 0.2)
    const ink = disabled ? HUD_PALETTE.inkSoft : HUD_PALETTE.ink
    ICON_DRAWERS[element.icon](
      ctx,
      rect.x + rect.width * (barWithIcon ? 0.14 : 0.5),
      rect.y + rect.height * (barWithIcon || element.text === undefined ? 0.5 : 0.32),
      size,
      ink,
    )
  }
  if (element.lines !== undefined) {
    const face = HUD_TEXT.body
    ctx.font = `${face.weight} ${face.size * scale}px ${HUD_FONT_STACK}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = HUD_PALETTE.ink
    let y = rect.y + 78 * scale
    for (const line of element.lines) {
      ctx.fillText(line, rect.x + 36 * scale, y, rect.width - 72 * scale)
      y += 48 * scale
    }
  }
}

/** Paint every element of the HUD in the order the model lists them. */
export function paintHudScreen(
  ctx: CanvasRenderingContext2D,
  screen: HudScreen,
  scale = 1,
): void {
  for (const element of screen.elements) {
    paintElement(ctx, element, scale)
  }
}
