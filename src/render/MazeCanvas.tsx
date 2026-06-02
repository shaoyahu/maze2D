/**
 * MazeCanvas — the React host for the game's main `<canvas>`.
 *
 * Responsibilities:
 *   1. Mount a `<canvas>` that fills its parent.
 *   2. Track size (ResizeObserver) and DPR (`window.devicePixelRatio`).
 *   3. On (maze, size, DPR) change, recompute the layout and rebuild
 *      the wall cache.
 *   4. Expose a `redraw(overlay?)` method via ref so the game loop
 *      (Phase 4) can re-blit the cache and optionally draw the player
 *      on top each frame.
 *
 * The component itself does *not* run a render loop — that's the
 * game loop's job, so the maze keeps drawing even when nothing is
 * moving. The component only repaints when its inputs change.
 */
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import type { Maze } from '../game/types'
import { type Area, type MazeLayout, computeMazeLayout } from './mazeRenderer'
import { type WallCache, blitWallCache, buildWallCache } from './wallCache'
import { type Theme } from './theme'

export interface MazeCanvasProps {
  /** The maze to render. `null` paints only the background. */
  maze: Maze | null
  /**
   * The active theme. Passed as a prop (rather than read
   * internally) so the cache rebuilds when the user toggles
   * themes — the cached wall bitmap embeds the wall color.
   */
  theme: Theme
}

export interface MazeCanvasHandle {
  /**
   * Repaint the visible canvas. If `overlay` is provided it is called
   * after the wall cache is blitted and the DPR transform has been
   * re-applied, so the overlay can draw in CSS pixel coordinates.
   */
  redraw: (overlay?: (ctx: CanvasRenderingContext2D, layout: MazeLayout) => void) => void
  /** Read-only access to the most recent layout (in CSS pixels). */
  getLayout: () => MazeLayout | null
  /** Read-only access to the most recent wall cache. */
  getCache: () => WallCache | null
}

export const MazeCanvas = forwardRef<MazeCanvasHandle, MazeCanvasProps>(function MazeCanvas(
  { maze, theme },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const cacheRef = useRef<WallCache | null>(null)
  const layoutRef = useRef<MazeLayout | null>(null)
  const dprRef = useRef<number>(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)
  const themeRef = useRef<Theme>(theme)
  // Keep the ref in sync with the prop. The game loop reads
  // through `themeRef.current` for the fallback background color
  // when there is no cache yet.
  themeRef.current = theme

  // CSS-pixel size of the canvas element, tracked in state so the
  // cache + layout rebuild when the window resizes.
  const [size, setSize] = useState<Area>(() => measureCanvas(canvasRef.current))

  // Resize + DPR tracking.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const measure = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      dprRef.current = dpr
      setSize({ width: rect.width, height: rect.height })
    }
    measure()

    const ro = new ResizeObserver(measure)
    ro.observe(canvas)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  // Resize the canvas backing store to match the CSS size × DPR.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = dprRef.current
    const targetW = Math.max(1, Math.floor(size.width * dpr))
    const targetH = Math.max(1, Math.floor(size.height * dpr))
    if (canvas.width !== targetW) canvas.width = targetW
    if (canvas.height !== targetH) canvas.height = targetH
  }, [size.width, size.height])

  // Rebuild the wall cache whenever the maze, layout, DPR, or
  // theme changes. The cache embeds wall colors, so a theme
  // switch is a re-render.
  useEffect(() => {
    if (!maze || size.width <= 0 || size.height <= 0) {
      cacheRef.current = null
      layoutRef.current = null
      return
    }
    const layout = computeMazeLayout(maze, size)
    layoutRef.current = layout
    cacheRef.current = buildWallCache(maze, layout, dprRef.current, theme)
  }, [maze, size, theme])

  const redraw = useCallback(
    (overlay?: (ctx: CanvasRenderingContext2D, layout: MazeLayout) => void) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const dpr = dprRef.current
      const cache = cacheRef.current
      if (cache) {
        blitWallCache(ctx, cache)
      } else {
        // No maze yet — paint the background.
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = themeRef.current.bg
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      }
      if (overlay) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        overlay(ctx, layoutRef.current as MazeLayout)
      }
    },
    [],
  )

  useImperativeHandle(
    ref,
    () => ({
      redraw,
      getLayout: () => layoutRef.current,
      getCache: () => cacheRef.current,
    }),
    [redraw],
  )

  // Repaint whenever the inputs that feed the cache change, so the
  // first frame after mount / resize / maze switch / theme change
  // is correct without needing the game loop to call us.
  useEffect(() => {
    redraw()
  }, [redraw, maze, size, theme])

  return <canvas ref={canvasRef} className="game-canvas" aria-label="Maze game canvas" />
})

function measureCanvas(canvas: HTMLCanvasElement | null): Area {
  if (!canvas) return { width: 0, height: 0 }
  const rect = canvas.getBoundingClientRect()
  return { width: rect.width, height: rect.height }
}
