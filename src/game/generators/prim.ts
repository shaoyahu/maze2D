/**
 * Randomized Prim's algorithm.
 *
 * Maintains a growing tree and a "frontier" — the set of walls that
 * separate a tree cell from a non-tree cell. At each step, pick a
 * random wall from the frontier, carve it, add the new cell to the
 * tree, and refresh the frontier with the new cell's outbound walls.
 *
 * This produces a *uniform* spanning tree (every spanning tree of the
 * grid graph is equally likely), the same distribution as Kruskal.
 */
import { type AlgoId, type Cell, type Maze, DIR_VEC } from '../types'
import type { Rng } from '../rng'
import { ALL_DIRS, carveBetween, createBuilder, idx } from '../grid'

interface FrontierWall {
  from: Cell
  to: Cell
}

export function generatePrim(
  width: number,
  height: number,
  seed: number,
  rng: Rng,
): Maze {
  if (width <= 0 || height <= 0) {
    throw new RangeError(`generatePrim: dimensions must be > 0, got ${width}x${height}`)
  }
  const builder = createBuilder(width, height)
  const inTree = new Uint8Array(width * height)
  const frontier: FrontierWall[] = []

  // Seed the tree at (0, 0) and prime the frontier.
  inTree[idx(width, 0, 0)] = 1
  addCellToFrontier(frontier, width, height, inTree, { x: 0, y: 0 })

  while (frontier.length > 0) {
    const pick = Math.floor(rng() * frontier.length)
    const cand = frontier[pick] as FrontierWall
    // Swap-remove: O(1) and order doesn't matter since we pick at random.
    frontier[pick] = frontier[frontier.length - 1] as FrontierWall
    frontier.pop()

    const toIdx = idx(width, cand.to.x, cand.to.y)
    if ((inTree[toIdx] as number) === 1) continue
    carveBetween(builder, cand.from, cand.to)
    inTree[toIdx] = 1
    addCellToFrontier(frontier, width, height, inTree, cand.to)
  }

  return {
    width,
    height,
    cellWalls: builder.walls,
    seed,
    algorithm: 'prim' satisfies AlgoId,
    start: { x: 0, y: 0 },
    goal: { x: width - 1, y: height - 1 },
  }
}

function addCellToFrontier(
  frontier: FrontierWall[],
  width: number,
  height: number,
  inTree: Uint8Array,
  cell: Cell,
): void {
  for (const dir of ALL_DIRS) {
    const v = DIR_VEC[dir]
    const nx = cell.x + v[0]
    const ny = cell.y + v[1]
    if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue
    if ((inTree[idx(width, nx, ny)] as number) === 1) continue
    frontier.push({ from: cell, to: { x: nx, y: ny } })
  }
}
