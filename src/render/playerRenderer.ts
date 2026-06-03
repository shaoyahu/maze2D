/**
 * Player drawing.
 *
 * The player is a rounded square that follows the tween's visual
 * position, plus a small notch indicating facing direction. It is
 * drawn *on top* of the wall cache; we never re-rasterize the cache
 * for the player.
 */
import type { Player } from '../game/types'
import type { MazeLayout } from './mazeRenderer'
import { DIR_VEC } from '../game/types'
import type { Theme } from './theme'

export function drawPlayer(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  layout: MazeLayout,
  player: Player,
  theme: Theme,
): void {
  const { cellSize, originX, originY } = layout
  const vx = player.visualX
  const vy = player.visualY
  const cx = originX + vx * cellSize + cellSize / 2
  const cy = originY + vy * cellSize + cellSize / 2
  const inset = Math.max(2, Math.floor(cellSize * 0.15))
  const size = cellSize - inset * 2
  const r = Math.max(2, Math.floor(cellSize * 0.18))

  // Body — uses `theme.player` (not `theme.goal`) so the player
  // doesn't visually merge with the goal cell marker when
  // standing on it.
  ctx.fillStyle = theme.player
  roundedRect(ctx, cx - size / 2, cy - size / 2, size, size, r)
  ctx.fill()

  // Facing indicator: a small dot offset from the body center along
  // the facing vector.
  const fv = DIR_VEC[player.facing]
  const offset = size * 0.22
  const dotR = Math.max(1.5, cellSize * 0.1)
  ctx.fillStyle = theme.bg
  ctx.beginPath()
  ctx.arc(cx + fv[0] * offset, cy + fv[1] * offset, dotR, 0, Math.PI * 2)
  ctx.fill()
}

/** Polyfill-free rounded rectangle path. */
function roundedRect(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}
