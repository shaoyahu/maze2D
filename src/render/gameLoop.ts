/**
 * The game's RAF loop. One tick:
 *
 *   1. Read input direction. If non-null and player is idle, try
 *      a move. The kernel will refuse mid-tween moves, which is
 *      what makes "rapid tapping doesn't pass through walls"
 *      a property of the code rather than a per-input heuristic.
 *   2. Step the tween by the frame's `dt`.
 *   3. Repaint the canvas: blit the cached walls, then overlay the
 *      player.
 *
 * The loop is started and stopped imperatively from a `useEffect`.
 * It does not own React state — it mutates the Zustand store and
 * the canvas. That keeps it cheap (no re-renders per frame) and
 * trivial to test in isolation.
 */
import type { MazeCanvasHandle } from './MazeCanvas'
import type { InputSource } from '../input/inputSource'
import { getGame } from '../app/store/gameStore'
import { readTheme } from './theme'
import { drawPlayer } from './playerRenderer'
import type { Direction } from '../game/types'

export interface GameLoopOptions {
  input: InputSource
  getCanvas: () => MazeCanvasHandle | null
}

export interface GameLoop {
  /** Stop the loop. Idempotent. */
  stop: () => void
}

export function startGameLoop(opts: GameLoopOptions): GameLoop {
  let raf = 0
  let last = 0
  let running = true

  const tick = (now: number) => {
    if (!running) return
    const dt = last === 0 ? 0 : Math.min(0.1, (now - last) / 1000)
    last = now

    const game = getGame()
    if (game.maze && game.status === 'playing') {
      const dir: Direction | null = opts.input.read()
      if (dir) game.attemptMove(dir)
    }
    // Reuse the snapshot above. Store actions call `get()`
    // internally, so passing the (now slightly stale) snapshot
    // is safe — it just avoids a second `getState()` call.
    if (dt > 0) game.step(dt)

    const canvas = opts.getCanvas()
    if (canvas) {
      const layout = canvas.getLayout()
      if (layout) {
        // Re-read the theme on every frame so the player
        // overlay picks up theme changes without restarting
        // the loop. The cost is a few `getComputedStyle`
        // calls — negligible next to canvas work.
        const theme = readTheme()
        canvas.redraw((ctx) => {
          drawPlayer(ctx, layout, getGame().player, theme)
        })
      }
    }

    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)

  return {
    stop() {
      if (!running) return
      running = false
      cancelAnimationFrame(raf)
    },
  }
}
