/**
 * Wilson's algorithm (uniform spanning tree via loop-erased random walks).
 *
 * 1. Add cell (0, 0) to the tree.
 * 2. Pick any unvisited cell. Perform a uniform random walk until
 *    stepping on a tree cell. While walking, maintain the current
 *    path; if the walk revisits a cell already on the path, truncate
 *    the path at that cell (this is the "loop erasure").
 * 3. Carve every wall along the loop-erased path, marking each cell
 *    as in-tree.
 * 4. Repeat until every cell is in the tree.
 *
 * Wilson's produces a *uniform* spanning tree (same as Prim/Kruskal)
 * but is more expensive. It's worth implementing because:
 *   - the algorithm is the most striking example of the loop-erased
 *     walk idea, and
 *   - it produces *visually* different mazes from Prim/Kruskal at the
 *     same seed (the long corridors are characteristic).
 */
import { type AlgoId, type Cell, type Maze, DIR_VEC } from '../types'
import type { Rng } from '../rng'
import { ALL_DIRS, carveBetween, createBuilder, idx } from '../grid'

export function generateWilson(
  width: number,
  height: number,
  seed: number,
  rng: Rng,
): Maze {
  if (width <= 0 || height <= 0) {
    throw new RangeError(`generateWilson: dimensions must be > 0, got ${width}x${height}`)
  }
  const builder = createBuilder(width, height)
  const inTree = new Uint8Array(width * height)
  const n = width * height

  // Seed the tree with one cell.
  inTree[idx(width, 0, 0)] = 1
  let inTreeCount = 1

  // Scratch buffers reused across walks.
  const path: Cell[] = []
  const pathSet = new Set<number>()

  while (inTreeCount < n) {
    // Pick the first unvisited cell (linear scan — fine for our sizes).
    let start: Cell | null = null
    for (let y = 0; y < height && start === null; y++) {
      for (let x = 0; x < width; x++) {
        if ((inTree[idx(width, x, y)] as number) === 0) {
          start = { x, y }
          break
        }
      }
    }
    if (start === null) break

    // Reset walk state.
    path.length = 0
    pathSet.clear()
    path.push(start)
    pathSet.add(idx(width, start.x, start.y))

    // Random walk until we hit the tree.
    while (true) {
      const cur = path[path.length - 1] as Cell
      const next = randomNeighbor(rng, width, height, cur)
      const nextIdx = idx(width, next.x, next.y)

      // Loop erase: if `next` is on the current path, truncate.
      if (pathSet.has(nextIdx)) {
        let truncateAt = -1
        for (let i = 0; i < path.length; i++) {
          const c = path[i] as Cell
          if (idx(width, c.x, c.y) === nextIdx) {
            truncateAt = i
            break
          }
        }
        if (truncateAt >= 0) {
          while (path.length > truncateAt + 1) {
            const removed = path.pop() as Cell
            pathSet.delete(idx(width, removed.x, removed.y))
          }
        }
      } else {
        path.push(next)
        pathSet.add(nextIdx)
      }

      if ((inTree[nextIdx] as number) === 1) break
    }

    // Carve the path. The last cell is already in the tree; everything
    // before it is newly added.
    for (let i = 0; i < path.length - 1; i++) {
      carveBetween(builder, path[i] as Cell, path[i + 1] as Cell)
      const c = path[i] as Cell
      const ci = idx(width, c.x, c.y)
      if ((inTree[ci] as number) === 0) {
        inTree[ci] = 1
        inTreeCount++
      }
    }
  }

  return {
    width,
    height,
    cellWalls: builder.walls,
    seed,
    algorithm: 'wilson' satisfies AlgoId,
    start: { x: 0, y: 0 },
    goal: { x: width - 1, y: height - 1 },
  }
}

/** Pick one of the 4 in-bounds neighbors at random. */
function randomNeighbor(rng: Rng, width: number, height: number, c: Cell): Cell {
  const candidates: Cell[] = []
  for (const dir of ALL_DIRS) {
    const v = DIR_VEC[dir]
    const nx = c.x + v[0]
    const ny = c.y + v[1]
    if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
      candidates.push({ x: nx, y: ny })
    }
  }
  return candidates[Math.floor(rng() * candidates.length)] as Cell
}
