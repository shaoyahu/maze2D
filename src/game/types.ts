/**
 * Core type definitions for the maze game kernel.
 *
 * Pure data — no React, no DOM, no Canvas. Everything in this file is
 * designed to be `readonly`/`const` to make algorithms easy to reason
 * about and tests trivial to construct.
 *
 * Wall encoding
 * -------------
 * Each cell stores a 4-bit wall flag in a Uint8Array:
 *
 *   bit 0 (1) = North wall up
 *   bit 1 (2) = East  wall up
 *   bit 2 (4) = South wall up
 *   bit 3 (8) = West  wall up
 *
 * A wall is "up" (impassable) when the bit is set; "carved" (open) when
 * the bit is clear. A freshly-allocated maze has every bit set (Wall.All).
 */

// Bitflag walls. We use `as const` instead of an enum so the file is
// compatible with `erasableSyntaxOnly`.
export const Wall = {
  None: 0,
  N: 1,
  E: 2,
  S: 4,
  W: 8,
  All: 0b1111,
} as const
export type Wall = (typeof Wall)[keyof typeof Wall]

export type Direction = 'N' | 'E' | 'S' | 'W'

/** Unit vector for moving one cell in a given direction. */
export const DIR_VEC: Readonly<Record<Direction, readonly [number, number]>> = {
  N: [0, -1],
  E: [1, 0],
  S: [0, 1],
  W: [-1, 0],
} as const

/** The opposite direction of each cardinal. */
export const OPPOSITE: Readonly<Record<Direction, Direction>> = {
  N: 'S',
  S: 'N',
  E: 'W',
  W: 'E',
} as const

export interface Cell {
  readonly x: number
  readonly y: number
}

export type AlgoId = 'dfs' | 'prim' | 'kruskal' | 'wilson'

/**
 * A wider tag for `Maze.algorithm`. `'hand'` marks levels whose
 * layout comes from a hand-authored string (see `parseHandLayout`)
 * rather than a generator in the registry. Generator-produced
 * mazes always have one of the four `AlgoId` values.
 */
export type MazeAlgo = AlgoId | 'hand'

/**
 * An immutable maze. `cellWalls` is a row-major Uint8Array of length
 * `width * height`; `cellWalls[y * width + x]` is the wall bits for that
 * cell. `start` and `goal` are game-specific anchors; generation
 * algorithms default to (0,0) and (w-1, h-1) but level definitions can
 * override.
 *
 * `seed` is only meaningful for generator-produced mazes and is
 * therefore optional — hand-designed levels don't have one.
 */
export interface Maze {
  readonly width: number
  readonly height: number
  readonly cellWalls: Uint8Array
  readonly seed?: number
  readonly algorithm: MazeAlgo
  readonly start: Cell
  readonly goal: Cell
}

/**
 * Player state. Mutated by the game loop and movement code; never
 * `readonly` because the player walks and tweens.
 */
export interface Player {
  cell: Cell
  visualX: number
  visualY: number
  tween: { from: Cell; to: Cell; t: number; duration: number } | null
  facing: Direction
}

export type GameStatus = 'playing' | 'won'

export interface GameState {
  maze: Maze
  player: Player
  status: GameStatus
  moves: number
  startedAt: number
}
