/**
 * Recursive-Backtracker (a.k.a. randomized DFS) maze generator.
 *
 * Algorithm:
 *   1. Mark every cell as unvisited.
 *   2. Pick a starting cell, mark visited, push onto a stack.
 *   3. While the stack is non-empty:
 *        Look at the top cell `c`. Collect its unvisited neighbors.
 *        If none, pop and continue.
 *        Else pick a random one, carve the wall between, mark visited,
 *        push it.
 *
 * The iterative form (stack, not recursion) is used to keep JS happy
 * with deep mazes and to make the call signature synchronous.
 *
 * Properties guaranteed:
 *   - Spanning tree: every cell reachable, no cycles, exactly V-1
 *     "passage" operations.
 *   - Perimeter: edge cells keep their outward-facing walls.
 *   - Determinism: same `seed` → bit-identical maze.
 */
import { type AlgoId, type Cell, type Maze, DIR_VEC } from '../types'
import type { Rng } from '../rng'
import { ALL_DIRS, carveBetween, createBuilder, idx } from '../grid'

export function generateDfs(
  width: number,
  height: number,
  seed: number,
  rng: Rng,
): Maze {
  if (width <= 0 || height <= 0) {
    throw new RangeError(`generateDfs: dimensions must be > 0, got ${width}x${height}`)
  }
  const builder = createBuilder(width, height)
  const visited = new Uint8Array(width * height)
  const stack: Cell[] = []
  const start: Cell = { x: 0, y: 0 }
  stack.push(start)
  visited[idx(width, 0, 0)] = 1

  while (stack.length > 0) {
    const cur = stack[stack.length - 1] as Cell
    const candidates: Cell[] = []
    for (const dir of ALL_DIRS) {
      const v = DIR_VEC[dir]
      const nx = cur.x + v[0]
      const ny = cur.y + v[1]
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue
      if (visited[idx(width, nx, ny)] === 1) continue
      candidates.push({ x: nx, y: ny })
    }
    if (candidates.length === 0) {
      stack.pop()
      continue
    }
    const next = candidates[Math.floor(rng() * candidates.length)] as Cell
    carveBetween(builder, cur, next)
    visited[idx(width, next.x, next.y)] = 1
    stack.push(next)
  }

  const maze: Maze = {
    width,
    height,
    cellWalls: builder.walls,
    seed,
    algorithm: 'dfs' satisfies AlgoId,
    start: { x: 0, y: 0 },
    goal: { x: width - 1, y: height - 1 },
  }
  return maze
}
