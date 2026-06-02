/**
 * Pure layout math + imperative drawing for a maze.
 *
 * `computeMazeLayout` decides how big each cell should be and where
 * the maze sits inside the available area. It's exported separately
 * because it's trivial to test in isolation.
 *
 * `drawMaze` does the actual rendering. It draws the floor, then
 * walls, then the start/goal markers. The player is *not* drawn here
 * — it lives in a separate dynamic layer so the static maze bitmap
 * can be cached.
 *
 * Coordinate convention: callers pass `layout` in CSS pixels and apply
 * a `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` before calling. Every
 * coordinate we use inside `drawMaze` is in CSS pixels.
 */
import { type Cell, type Maze, Wall } from '../game/types'
import type { Theme } from './theme'

/** A pixel area in CSS pixels (the visible canvas size). */
export interface Area {
  width: number
  height: number
}

export interface MazeLayout {
  /** Edge length of one maze cell, in CSS pixels. */
  cellSize: number
  /** Top-left of the maze (CSS pixels) inside `area`. */
  originX: number
  originY: number
  /** Total drawn size of the maze in CSS pixels. */
  width: number
  height: number
}

/**
 * Pick the largest cell size that lets the whole maze fit inside
 * `area` (with no padding — the perimeter walls *are* the border).
 * The maze is centered in any leftover space.
 */
export function computeMazeLayout(maze: Maze, area: Area): MazeLayout {
  const cellSize = Math.max(
    1,
    Math.floor(Math.min(area.width / maze.width, area.height / maze.height)),
  )
  const width = cellSize * maze.width
  const height = cellSize * maze.height
  const originX = (area.width - width) / 2
  const originY = (area.height - height) / 2
  return { cellSize, originX, originY, width, height }
}

/**
 * Draw the entire static maze (floor, walls, start, goal). The player
 * is intentionally *not* drawn — see the file header.
 */
export function drawMaze(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  maze: Maze,
  layout: MazeLayout,
  theme: Theme,
): void {
  const { cellSize, originX, originY } = layout

  // Floor (fill the whole maze rectangle).
  ctx.fillStyle = theme.floor
  ctx.fillRect(originX, originY, layout.width, layout.height)

  // Walls.
  ctx.strokeStyle = theme.wall
  ctx.lineWidth = theme.wallStroke
  ctx.lineCap = 'square'
  ctx.beginPath()
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const w = maze.cellWalls[y * maze.width + x] as number
      const cx = originX + x * cellSize
      const cy = originY + y * cellSize
      // North wall of this cell.
      if ((w & Wall.N) !== 0) {
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + cellSize, cy)
      }
      // West wall of this cell.
      if ((w & Wall.W) !== 0) {
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx, cy + cellSize)
      }
      // South wall: only the bottom row, to avoid drawing twice.
      if (y === maze.height - 1 && (w & Wall.S) !== 0) {
        ctx.moveTo(cx, cy + cellSize)
        ctx.lineTo(cx + cellSize, cy + cellSize)
      }
      // East wall: only the rightmost column, to avoid drawing twice.
      if (x === maze.width - 1 && (w & Wall.E) !== 0) {
        ctx.moveTo(cx + cellSize, cy)
        ctx.lineTo(cx + cellSize, cy + cellSize)
      }
    }
  }
  ctx.stroke()

  // Start + goal markers (filled squares inset slightly from the cell).
  const markerInset = Math.max(2, Math.floor(cellSize * 0.2))
  drawMarker(ctx, maze.start, originX, originY, cellSize, markerInset, theme.start)
  drawMarker(ctx, maze.goal, originX, originY, cellSize, markerInset, theme.goal)
}

function drawMarker(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  cell: Cell,
  originX: number,
  originY: number,
  cellSize: number,
  inset: number,
  color: string,
): void {
  ctx.fillStyle = color
  ctx.fillRect(
    originX + cell.x * cellSize + inset,
    originY + cell.y * cellSize + inset,
    cellSize - 2 * inset,
    cellSize - 2 * inset,
  )
}
