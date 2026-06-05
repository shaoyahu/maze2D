/**
 * 在不可变的 `Maze` 上做 BFS。
 *
 * `bfsReachable` 是属性测试用来断言"迷宫是完美的" —— 即从起点
 * 能到达所有单元格 —— 的基准。
 *
 * `bfsPath` 找出两格之间的显式最短路径（按格数计）。它**不**在运行
 * 时游戏里使用（玩家自己走迷宫），但支撑着开发态"显示解法"覆盖层
 * 以及"关卡可解"预检。
 */
import { type Cell, type Maze, DIR_VEC } from './types'
import { ALL_DIRS, hasWall, idx, inBounds } from './grid'

/** 从 `maze.start` 出发可达的全部单元格下标。 */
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
 * 从 `from` 到 `to`（默认为起点/终点）的最短路径。若终点不可达则返回
 * `null` —— 对于合法的完美迷宫这不会发生，因此调用方在生产代码里可
 * 以放心地断言非空。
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
