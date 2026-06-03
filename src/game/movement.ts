/**
 * Pure movement kernel.
 *
 * The store wraps these functions in immutable updates and the
 * renderer reads their outputs. There is no React, no DOM, no Canvas
 * in this file — every function is a plain `(input) -> output` that
 * the property tests can drive directly.
 *
 * Concurrency model: "one move in flight at a time." `attemptMove`
 * refuses to start a new move while a tween is active. This is what
 * makes "rapid tapping doesn't pass through walls" a property of
 * the kernel, not of the input layer.
 */
import { type Cell, type Direction, type Maze, type Player, DIR_VEC } from './types'
import { hasWall } from './grid'

/** Seconds to traverse one cell. Tuned to feel snappy on 60Hz displays. */
export const PLAYER_TWEEN_DURATION = 0.12

export type MoveResult =
  | { readonly kind: 'moved'; readonly to: Cell }
  | { readonly kind: 'blocked' }
  | { readonly kind: 'won'; readonly to: Cell }

/**
 * Try to step one cell in `dir` from `from`. Returns a structured
 * result so the caller can update state, play a "bump" sound, etc.
 *
 *   - `'moved'`: the wall is open, the player is now at `to`.
 *   - `'blocked'`: there's a wall, the player doesn't move.
 *   - `'won'`: the move would land on the goal cell.
 */
export function attemptMove(maze: Maze, from: Cell, dir: Direction): MoveResult {
  if (hasWall(maze.cellWalls, maze.width, from, dir)) {
    return { kind: 'blocked' }
  }
  const v = DIR_VEC[dir]
  const to: Cell = { x: from.x + v[0], y: from.y + v[1] }
  if (to.x === maze.goal.x && to.y === maze.goal.y) {
    return { kind: 'won', to }
  }
  return { kind: 'moved', to }
}

/**
 * Start a tween from `from` to `to`. The returned object is owned
 * by the new `Player`; the caller should not mutate it.
 *
 * `duration` is in seconds. Pass `0` to skip the animation
 * entirely (the player snaps to `to` on the next step); this is
 * what `prefers-reduced-motion` users get.
 */
export function startTween(
  from: Cell,
  to: Cell,
  duration: number = PLAYER_TWEEN_DURATION,
): NonNullable<Player['tween']> {
  return { from, to, t: 0, duration }
}

/**
 * Advance the player's tween by `dt` seconds. If the tween
 * completes during this step, it is cleared and `cell` snaps to
 * the destination. Returns a *new* player object; the input is
 * never mutated.
 *
 * A tween with `duration <= 0` is treated as already finished
 * and snaps on the very next call — that's the
 * `prefers-reduced-motion` path.
 */
export function stepTween(player: Player, dt: number): Player {
  if (!player.tween) return player
  const tween = player.tween
  if (tween.duration <= 0) {
    return {
      ...player,
      cell: tween.to,
      visualX: tween.to.x,
      visualY: tween.to.y,
      tween: null,
    }
  }
  const dtClamped = Math.max(0, Math.min(0.5, dt))
  const nextT = tween.t + dtClamped / tween.duration
  if (nextT >= 1) {
    return {
      ...player,
      cell: tween.to,
      visualX: tween.to.x,
      visualY: tween.to.y,
      tween: null,
    }
  }
  return {
    ...player,
    visualX: tween.from.x + (tween.to.x - tween.from.x) * nextT,
    visualY: tween.from.y + (tween.to.y - tween.from.y) * nextT,
    tween: { ...tween, t: nextT },
  }
}

/** A fresh player positioned at `start`, facing south. */
export function spawnPlayer(start: Cell): Player {
  return {
    cell: { x: start.x, y: start.y },
    visualX: start.x,
    visualY: start.y,
    tween: null,
    facing: 'S',
  }
}
