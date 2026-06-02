/**
 * BFS over an immutable `Maze`.
 *
 * `bfsReachable` is the oracle our property tests use to assert that
 * a generated maze is "perfect" — every cell reachable from the start.
 *
 * `bfsPath` finds an explicit shortest path (in cells) between two
 * cells. It is *not* used in the runtime game (the player walks the
 * maze), but it powers the dev-only "show solution" overlay and the
 * "level solvable" precheck.
 */
import { type Cell, type Maze, DIR_VEC } from './types'
import { ALL_DIRS, hasWall, idx, inBounds } from './grid'

/** All cell indices reachable from `maze.start`. */
export function bfsReachable(maze: Maze): ReadonlySet<number> {
  const visited = new Set<number>()
  const queue: Cell[] = [{ x: maze.start.x, y: maze.start.y }]
  visited.add(idx(maze.width, maze.start.x, maze.start.y))
  let head = 0
  while (head < queue.length) {
    const c = queue[head++] as Cell
    for (const dir of ALL_DIRS) {
      if (hasWall(maze.cellWalls, maze.width, c, dir)) continue
      const v = DIR_VEC[dir]
      const nx = c.x + v[0]
      const ny = c.y + v[1]
      if (!inBounds(maze.width, maze.height, nx, ny)) continue
      const ni = idx(maze.width, nx, ny)
      if (visited.has(ni)) continue
      visited.add(ni)
      queue.push({ x: nx, y: ny })
    }
  }
  return visited
}

/**
 * Shortest path from `from` to `to` (defaults to start/goal). Returns
 * `null` if the goal is unreachable — which should not happen for a
 * valid perfect maze, so the caller is free to assert non-null in
 * production code paths.
 */
export function bfsPath(
  maze: Maze,
  from: Cell = maze.start,
  to: Cell = maze.goal,
): readonly Cell[] | null {
  if (from.x === to.x && from.y === to.y) {
    return [from]
  }
  const visited = new Set<number>()
  const parent = new Map<number, Cell>()
  const queue: Cell[] = [from]
  visited.add(idx(maze.width, from.x, from.y))
  let head = 0
  let found = false
  while (head < queue.length) {
    const c = queue[head++] as Cell
    for (const dir of ALL_DIRS) {
      if (hasWall(maze.cellWalls, maze.width, c, dir)) continue
      const v = DIR_VEC[dir]
      const nx = c.x + v[0]
      const ny = c.y + v[1]
      if (!inBounds(maze.width, maze.height, nx, ny)) continue
      const ni = idx(maze.width, nx, ny)
      if (visited.has(ni)) continue
      visited.add(ni)
      if (nx === to.x && ny === to.y) {
        parent.set(ni, c)
        found = true
        break
      }
      parent.set(ni, c)
      queue.push({ x: nx, y: ny })
    }
    if (found) break
  }
  if (!found) return null
  const path: Cell[] = []
  let cur: Cell = to
  path.push(cur)
  while (cur.x !== from.x || cur.y !== from.y) {
    const p = parent.get(idx(maze.width, cur.x, cur.y))
    if (!p) return null
    cur = p
    path.push(cur)
  }
  return path.reverse()
}
