/**
 * 递归回溯（即随机化 DFS）迷宫生成器。
 *
 * 算法：
 *   1. 把所有格子标为未访问。
 *   2. 选一个起点，标为已访问并压栈。
 *   3. 当栈非空时：
 *        看栈顶格子 `c`。收集它的未访问邻居。
 *        若没有，弹出，继续。
 *        否则随机选一个，凿开之间的墙，标为已访问，压栈。
 *
 * 使用迭代形态（栈、不是递归）让 JS 在迷宫很深时不会爆栈，也让
 * 签名可以保持同步。
 *
 * 保证的性质：
 *   - 生成树：所有格子可达，无环，"通道"操作恰好 V-1 次。
 *   - 边界：边缘格子向外的墙保留。
 *   - 确定性：同一颗 `seed` → 位级别相同的迷宫。
 */
import { type AlgoId, type Cell, type Maze, DIR_VEC } from '@game/types'
import type { Rng } from '@game/rng'
import { ALL_DIRS, carveBetween, createBuilder, idx } from '@game/grid'

/**
 * 用递归回溯算法生成迷宫。
 *
 * `rng` 闭包才是真正的随机源 —— 传 `createRng(seed)` 来获得确定性。
 * `seed` 参数只会写到返回的 `Maze.seed` 上，供下游消费方（调试
 * 覆盖层、分析）使用，**不**用来驱动生成：
 * `generateDfs(5, 5, 42, createRng(99))` 会产出 `seed = 42` 但
 * 墙体由 99 决定的迷宫。
 */
export function generateDfs(
  width: number,
  height: number,
  seed: number,
  rng: Rng,
): Maze {
  if (width <= 0 || height <= 0) {
    throw new RangeError(`generateDfs: 维度必须 > 0，得到 ${width}x${height}`)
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
