/**
 * Wilson 算法（基于环擦除随机游走的均匀生成树）。
 *
 * 1. 把格子 (0, 0) 加入树。
 * 2. 选任意未访问的格子。做均匀随机游走，直到踏入树中。游走期间
 *    维护当前路径；若再次走到已在路径上的格子，就把路径在该点处
 *    截断（这就是"环擦除"）。
 * 3. 沿环擦除后的路径凿开所有墙，把路上的格子都标记为已入树。
 * 4. 重复直到所有格子都入树。
 *
 * Wilson 产出**均匀**生成树（与 Prim/Kruskal 分布相同），但代价更高。
 * 值得实现是因为：
 *   - 该算法是环擦除随机游走思想最鲜明的示例；
 *   - 在同一颗种子上，Wilson 与 Prim/Kruskal 的迷宫**视觉上**不同
 *     （Wilson 那些长长的走廊是其特征）。
 */
import { type AlgoId, type Cell, type Maze, DIR_VEC } from '@game/types'
import type { Rng } from '@game/rng'
import { ALL_DIRS, carveBetween, createBuilder, idx } from '@game/grid'

/**
 * 用 Wilson 环擦除随机游走算法生成迷宫。
 *
 * `rng` 闭包才是真正的随机源 —— 传 `createRng(seed)` 来获得确定性。
 * `seed` 参数只会写到返回的 `Maze.seed` 上，供下游消费方（调试
 * 覆盖层、分析）使用，**不**用来驱动生成：
 * `generateWilson(5, 5, 42, createRng(99))` 会产出 `seed = 42` 但
 * 墙体由 99 决定的迷宫。
 */
export function generateWilson(
  width: number,
  height: number,
  seed: number,
  rng: Rng,
): Maze {
  if (width <= 0 || height <= 0) {
    throw new RangeError(`generateWilson: 维度必须 > 0，得到 ${width}x${height}`)
  }
  const builder = createBuilder(width, height)
  const inTree = new Uint8Array(width * height)
  const n = width * height

  // 用一格给树播种。
  inTree[idx(width, 0, 0)] = 1
  let inTreeCount = 1

  // 跨多次游走复用的临时缓冲。
  const path: Cell[] = []
  const pathSet = new Set<number>()

  while (inTreeCount < n) {
    // 选第一个未访问的格子（线性扫描 —— 对我们的尺寸足够）。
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

    // 重置游走状态。
    path.length = 0
    pathSet.clear()
    path.push(start)
    pathSet.add(idx(width, start.x, start.y))

    // 随机游走直到踏入树中。
    while (true) {
      const cur = path[path.length - 1] as Cell
      const next = randomNeighbor(rng, width, height, cur)
      const nextIdx = idx(width, next.x, next.y)

      // 环擦除：若 `next` 已在当前路径上，截断之。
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

    // 凿通路径。最后一格已经在树里；前面的都是新加入的。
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

/** 从 4 个边界内邻居中随机挑一个。 */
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
