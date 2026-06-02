/**
 * Grid primitives shared by every generator and the pathfinder.
 *
 * The maze is stored as a flat `Uint8Array` of wall bits (see `types.ts`).
 * This module is deliberately allocation-light: the hot loops in DFS
 * and BFS run millions of times, so we pass `width` separately instead
 * of carrying a Maze reference around.
 */
import {
  type Cell,
  type Direction,
  DIR_VEC,
  OPPOSITE,
  Wall,
} from './types'

export const ALL_DIRS: readonly Direction[] = ['N', 'E', 'S', 'W']

/** Row-major linear index. */
export function idx(width: number, x: number, y: number): number {
  return y * width + x
}

/** Bounds check for a coordinate pair. */
export function inBounds(width: number, height: number, x: number, y: number): boolean {
  return x >= 0 && x < width && y >= 0 && y < height
}

/** The single bit that represents `dir` in a cell's wall flag. */
export function wallBitFor(dir: Direction): Wall {
  switch (dir) {
    case 'N': return Wall.N
    case 'E': return Wall.E
    case 'S': return Wall.S
    case 'W': return Wall.W
  }
}

/** Convert a unit delta to the cardinal direction it points to. */
export function directionFromDelta(dx: number, dy: number): Direction {
  if (dx === 1) return 'E'
  if (dx === -1) return 'W'
  if (dy === 1) return 'S'
  return 'N'
}

/** `true` if the wall is currently up (bit set, impassable). */
export function hasWall(
  walls: Uint8Array,
  width: number,
  c: Cell,
  dir: Direction,
): boolean {
  return ((walls[idx(width, c.x, c.y)] as number) & wallBitFor(dir)) !== 0
}

/** All in-bounds neighbors of a cell, in a fixed order. */
export function neighbors(width: number, height: number, c: Cell): Cell[] {
  const out: Cell[] = []
  for (const dir of ALL_DIRS) {
    const v = DIR_VEC[dir]
    const nx = c.x + v[0]
    const ny = c.y + v[1]
    if (inBounds(width, height, nx, ny)) {
      out.push({ x: nx, y: ny })
    }
  }
  return out
}

/**
 * A mutable working copy used by generators. The final maze is built
 * by carving walls into `walls` and then handing the array to an
 * immutable `Maze` value.
 */
export interface MazeBuilder {
  width: number
  height: number
  walls: Uint8Array
}

export function createBuilder(width: number, height: number): MazeBuilder {
  return {
    width,
    height,
    walls: new Uint8Array(width * height).fill(Wall.All),
  }
}

/**
 * Carve a passage between two *adjacent* cells. Throws if they aren't
 * neighbors — this is a programmer error, not a runtime condition we
 * want to swallow.
 */
export function carveBetween(builder: MazeBuilder, a: Cell, b: Cell): void {
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (Math.abs(dx) + Math.abs(dy) !== 1) {
    throw new Error(`carveBetween: ${JSON.stringify(a)} and ${JSON.stringify(b)} are not adjacent`)
  }
  const dir = directionFromDelta(dx, dy)
  const opposite = OPPOSITE[dir]
  const w = wallBitFor(dir)
  const wo = wallBitFor(opposite)
  const ai = idx(builder.width, a.x, a.y)
  const bi = idx(builder.width, b.x, b.y)
  builder.walls[ai] = (builder.walls[ai] as number) & ~w
  builder.walls[bi] = (builder.walls[bi] as number) & ~wo
}
