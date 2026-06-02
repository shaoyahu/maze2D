/**
 * Static maze bitmap cache.
 *
 * The walls, floor, start and goal never move during a game. We
 * rasterize them once into an offscreen canvas at the current DPR,
 * then blit that bitmap to the visible canvas each frame. Phase 4
 * will draw the player on top; the cache itself is never mutated
 * mid-game.
 *
 * We use `OffscreenCanvas` when it's available (modern browsers and
 * workers) and fall back to a detached `<canvas>` element otherwise.
 * Either way, the rest of the codebase only ever sees a
 * `CanvasImageSource`-compatible object.
 */
import type { Maze } from '../game/types'
import type { Theme } from './theme'
import { type MazeLayout, drawMaze } from './mazeRenderer'

export type Bitmap = HTMLCanvasElement | OffscreenCanvas

export interface WallCache {
  /** The pre-rasterized maze bitmap. */
  bitmap: Bitmap
  /** Layout the cache was built for. */
  layout: MazeLayout
  /** Native (DPR-scaled) pixel size of `bitmap`. */
  nativeWidth: number
  nativeHeight: number
}

/**
 * Build a new cache. The cache owns a canvas of size
 * `(layout.width * dpr, layout.height * dpr)` and bakes the maze
 * into it.
 */
export function buildWallCache(
  maze: Maze,
  layout: MazeLayout,
  dpr: number,
  theme: Theme,
): WallCache {
  const nativeWidth = Math.max(1, Math.round(layout.width * dpr))
  const nativeHeight = Math.max(1, Math.round(layout.height * dpr))
  const bitmap = createBitmap(nativeWidth, nativeHeight)
  const ctx = bitmap.getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null
  if (!ctx) {
    throw new Error('buildWallCache: 2D context unavailable on bitmap')
  }
  // Render at CSS pixel coordinates by undoing DPR on this offscreen
  // canvas. The visible canvas applies its own DPR transform on draw.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  drawMaze(ctx, maze, layout, theme)
  return { bitmap, layout, nativeWidth, nativeHeight }
}

/**
 * Blit a wall cache onto the visible context. Resets the visible
 * context's transform so coordinates are in native pixels.
 */
export function blitWallCache(ctx: CanvasRenderingContext2D, cache: WallCache): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, cache.nativeWidth, cache.nativeHeight)
  ctx.drawImage(cache.bitmap, 0, 0)
}

function createBitmap(w: number, h: number): Bitmap {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h)
  }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
