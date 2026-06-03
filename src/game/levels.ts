/**
 * Level system.
 *
 * Two kinds of levels:
 *
 *   1. **Hand-designed** — a fixed 2D string layout. The parser
 *      (`parseHandLayout`) carves the `cellWalls` array by
 *      clearing the wall bit on each side of every pair of
 *      adjacent open cells. The result is a fully-walkable maze
 *      (possibly with cycles; hand levels don't have to be
 *      spanning trees).
 *
 *   2. **Modes** — `procedural` (current free-play) and
 *      `endless` (procedural with a difficulty that grows the
 *      grid on each win). Both are dispatched in
 *      `buildLevelMaze`.
 *
 * The UI treats every entry in `LEVELS` the same way: pick one,
 * get a maze. The procedural / endless entries just don't have
 * a fixed layout — they read the user's algorithm / size, or
 * compute it from the difficulty counter, respectively.
 */
import { type AlgoId, type Cell, type Maze, Wall } from './types'
import { createRng } from './rng'
import { generateDfs } from './generators/dfs'
import { GENERATORS } from './registry'

export type LevelId = 'procedural' | 'endless' | 'level-1' | 'level-2' | 'level-3'

export type HandLevelId = Exclude<LevelId, 'procedural' | 'endless'>

export interface LevelMeta {
  readonly id: LevelId
  readonly name: string
}

export const LEVELS: readonly LevelMeta[] = [
  { id: 'procedural', name: 'Procedural' },
  { id: 'endless', name: 'Endless' },
  { id: 'level-1', name: '1. Crossroads' },
  { id: 'level-2', name: '2. Spiral' },
  { id: 'level-3', name: '3. Maze Box' },
]

/** Hand-designed levels, keyed by id. */
export const HAND_LEVELS: Readonly<Record<HandLevelId, readonly string[]>> = {
  'level-1': [
    '#######',
    '#S    #',
    '# ### #',
    '# # # #',
    '# #   #',
    '# # #G#',
    '#######',
  ],
  'level-2': [
    '#########',
    '#S      #',
    '# ##### #',
    '# #   # #',
    '# # # # #',
    '# # #G# #',
    '# # ### #',
    '# #     #',
    '#########',
  ],
  'level-3': [
    '###########',
    '#S        #',
    '# ####### #',
    '# #     # #',
    '# # ### # #',
    '# # # # # #',
    '# # # # # #',
    '# # # # #G#',
    '# #       #',
    '###########',
  ],
}

export const HAND_LEVEL_IDS: readonly HandLevelId[] = ['level-1', 'level-2', 'level-3']

/**
 * Convert a 2D string layout into a `Maze`. Each character is:
 *
 *   - `'#'` — wall cell (impassable). All 4 wall bits set.
 *   - `' '` — open floor.
 *   - `'S'` — start cell (also open).
 *   - `'G'` — goal cell (also open).
 *
 * Passages are carved symmetrically: if two open cells are
 * adjacent, the wall bit is cleared on both sides.
 */
export function parseHandLayout(layout: readonly string[]): Maze {
  const h = layout.length
  if (h === 0) throw new Error('Empty hand layout')
  const w = (layout[0] as string).length
  if (w === 0) throw new Error('Empty hand layout row')
  for (let y = 0; y < h; y++) {
    if ((layout[y] as string).length !== w) {
      throw new Error(
        `Hand layout row ${y} has length ${(layout[y] as string).length}, expected ${w}`,
      )
    }
  }

  const walls = new Uint8Array(w * h).fill(Wall.All)
  const open = new Uint8Array(w * h) // 1 if the cell is open (floor / start / goal)
  let start: Cell | null = null
  let goal: Cell | null = null

  for (let y = 0; y < h; y++) {
    const row = layout[y] as string
    for (let x = 0; x < w; x++) {
      const ch = row[x]
      if (ch === '#') continue
      open[y * w + x] = 1
      if (ch === 'S') start = { x, y }
      else if (ch === 'G') goal = { x, y }
    }
  }
  if (start === null) throw new Error('Hand layout has no S (start)')
  if (goal === null) throw new Error('Hand layout has no G (goal)')

  // Carve passages between adjacent open cells. We only check N
  // and W neighbors so each passage is carved exactly once. The
  // starting state (Wall.All on every cell) means an open cell
  // surrounded by wall cells keeps all its walls up — the right
  // behavior.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (open[i] !== 1) continue
      if (x > 0) {
        const wi = y * w + (x - 1)
        if (open[wi] === 1) {
          walls[i] = (walls[i] as number) & ~Wall.W
          walls[wi] = (walls[wi] as number) & ~Wall.E
        }
      }
      if (y > 0) {
        const ni = (y - 1) * w + x
        if (open[ni] === 1) {
          walls[i] = (walls[i] as number) & ~Wall.N
          walls[ni] = (walls[ni] as number) & ~Wall.S
        }
      }
    }
  }

  return {
    width: w,
    height: h,
    cellWalls: walls,
    // Not generator-produced — tag the algorithm explicitly so
    // consumers (tests, debug overlays, future analytics) can
    // tell hand layouts apart from generated ones.
    algorithm: 'hand',
    start,
    goal,
  }
}

/** Starting grid size for endless mode (difficulty = 0). */
export const ENDLESS_START_SIZE = 8
/** How many cells to add per side per difficulty step. */
export const ENDLESS_SIZE_STEP = 2
/** Cap on endless size so the maze stays playable. */
export const ENDLESS_MAX_SIZE = 60

/** Map a difficulty counter to a grid side length. */
export function endlessSize(difficulty: number): number {
  return Math.min(
    ENDLESS_MAX_SIZE,
    ENDLESS_START_SIZE + Math.max(0, difficulty) * ENDLESS_SIZE_STEP,
  )
}

export interface BuildLevelOpts {
  algorithm: AlgoId
  size: number
  seed: number
  difficulty: number
}

/**
 * Build a maze for the given level.
 *
 *  - `procedural` — uses the user's algorithm + size with the
 *    current seed.
 *  - `endless` — always DFS, size grows with difficulty.
 *  - hand-designed — parses the level's fixed layout.
 */
export function buildLevelMaze(level: LevelId, opts: BuildLevelOpts): Maze {
  if (level === 'procedural') {
    return GENERATORS[opts.algorithm](
      opts.size,
      opts.size,
      opts.seed,
      createRng(opts.seed),
    )
  }
  if (level === 'endless') {
    const n = endlessSize(opts.difficulty)
    return generateDfs(n, n, opts.seed, createRng(opts.seed))
  }
  return parseHandLayout(HAND_LEVELS[level])
}
