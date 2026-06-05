/**
 * 随机化 Prim 算法。
 *
 * 维护一个不断生长的树和一个"前沿" —— 即分隔树内格与树外格的那些
 * 墙。每一步从前沿中随机选一面墙凿开，把对应的新格子加入树，再用
 * 新格子的外向墙刷新前沿。
 *
 * 这会产出**均匀**生成树（网格图的每棵生成树等概率出现），分布
 * 与 Kruskal 相同。
 */
import { type AlgoId, type Cell, type Maze, DIR_VEC } from '@game/types'
import type { Rng } from '@game/rng'
import { ALL_DIRS, carveBetween, createBuilder, idx } from '@game/grid'

interface FrontierWall {
  from: Cell
  to: Cell
}

/**
 * 用随机化 Prim 算法生成迷宫。
 *
 * `rng` 闭包才是真正的随机源 —— 传 `createRng(seed)` 来获得确定性。
 * `seed` 参数只会写到返回的 `Maze.seed` 上，供下游消费方（调试
 * 覆盖层、分析）使用，**不**用来驱动生成：
 * `generatePrim(5, 5, 42, createRng(99))` 会产出 `seed = 42` 但
 * 墙体由 99 决定的迷宫。
 */
export function generatePrim(
  width: number,
  height: number,
  seed: number,
  rng: Rng,
): Maze {
  if (width <= 0 || height <= 0) {
    throw new RangeError(`generatePrim: 维度必须 > 0，得到 ${width}x${height}`)
  }
  const builder = createBuilder(width, height)
  const inTree = new Uint8Array(width * height)
  const frontier: FrontierWall[] = []

  // 从 (0, 0) 开始种树，并初始化前沿。
  inTree[idx(width, 0, 0)] = 1
  addCellToFrontier(frontier, width, height, inTree, { x: 0, y: 0 })

  while (frontier.length > 0) {
    const pick = Math.floor(rng() * frontier.length)
    const cand = frontier[pick] as FrontierWall
    // 交换-移除：O(1) 且因为随机选取，顺序无关紧要。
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
