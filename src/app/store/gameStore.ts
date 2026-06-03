/**
 * Game state — single Zustand store.
 *
 * Why Zustand: the game loop needs to read and write player state
 * 60 times a second without React re-renders. Zustand's
 * `getState`/`setState` API is exactly that, and `useGameStore(...)`
 * with a selector gives components a normal subscription.
 *
 * The store wraps the pure movement kernel (`@game/movement`) — it
 * never inlines the move/tween logic. That keeps the kernel
 * independently testable and means we can swap this store out for a
 * different shape (e.g. a reducer) without touching `movement.ts`.
 */
import { create } from 'zustand'
import type { Direction, GameState, Maze } from '../../game/types'
import {
  attemptMove as attemptMoveKernel,
  spawnPlayer,
  startTween,
  stepTween as stepTweenKernel,
} from '../../game/movement'
import { prefersReducedMotion } from '../../util/a11y'

export type AttemptResult = 'moved' | 'blocked' | 'won' | 'ignored'

export interface GameStore extends Omit<GameState, 'maze'> {
  maze: Maze | null
  /** Replace the maze and respawn the player at the new start. */
  setMaze: (maze: Maze) => void
  /**
   * Try to step one cell in `dir`. No-op if a tween is in progress
   * or the game has been won.
   */
  attemptMove: (dir: Direction) => AttemptResult
  /** Advance the player's tween by `dt` seconds. */
  step: (dt: number) => void
  /** Reset player + counters without regenerating the maze. */
  resetPlayer: () => void
}

export const useGameStore = create<GameStore>((set, get) => ({
  maze: null,
  player: spawnPlayer({ x: 0, y: 0 }),
  status: 'playing',
  moves: 0,
  startedAt: 0,

  setMaze: (maze) =>
    set({
      maze,
      player: spawnPlayer(maze.start),
      status: 'playing',
      moves: 0,
      startedAt: Date.now(),
    }),

  attemptMove: (dir) => {
    const s = get()
    if (!s.maze) return 'ignored'
    if (s.status === 'won') return 'ignored'
    if (s.player.tween) return 'ignored' // mid-animation
    const r = attemptMoveKernel(s.maze, s.player.cell, dir)
    if (r.kind === 'blocked') return 'blocked'
    set({
      player: {
        ...s.player,
        cell: r.to,
        visualX: s.player.cell.x,
        visualY: s.player.cell.y,
        tween: startTween(
          s.player.cell,
          r.to,
          prefersReducedMotion() ? 0 : undefined,
        ),
        facing: dir,
      },
      moves: s.moves + 1,
      status: r.kind === 'won' ? 'won' : 'playing',
    })
    return r.kind === 'won' ? 'won' : 'moved'
  },

  step: (dt) => {
    const s = get()
    if (!s.player.tween) return
    set({ player: stepTweenKernel(s.player, dt) })
  },

  resetPlayer: () => {
    const s = get()
    if (!s.maze) return
    set({
      player: spawnPlayer(s.maze.start),
      status: 'playing',
      moves: 0,
      startedAt: Date.now(),
    })
  },
}))

// Convenience accessors for non-React code (game loop, tests).
export const getGame = () => useGameStore.getState()
export const setGame = (partial: Partial<GameStore>) => useGameStore.setState(partial)
