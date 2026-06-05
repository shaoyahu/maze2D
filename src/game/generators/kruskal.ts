/**
 * 随机化 Kruskal 算法。
 *
 * 每个格子一开始自成一个分量。洗牌所有内部墙。对于每面墙，如果它
 * 两侧的两个格子分属不同分量，就凿开这面墙并把两个分量合并。
 *
 * 配合路径压缩的并查集后，时间复杂度基本是 O((V+E) α(V)) —— 对
 * 任何实际尺寸的迷宫都是线性的。生成的分布与 Prim 相同（都是均匀
 * 生成树）。
 */
import { type AlgoId, type Cell, type Maze } from '@game/types'
import type { Rng } from '@game/rng'
import { carveBetween, createBuilder, idx } from '@game/grid'

interface Edge {
  a: Cell
  b: Cell
}

/**
 * 用随机化 Kruskal 算法生成迷宫。
 *
 * `rng` 闭包才是真正的随机源 —— 传 `createRng(seed)` 来获得确定性。
 * `seed` 参数只会写到返回的 `Maze.seed` 上，供下游消费方（调试
 * 覆盖层、分析）使用，**不**用来驱动生成：
 * `generateKruskal(5, 5, 42, createRng(99))` 会产出 `seed = 42` 但
 * 墙体由 99 决定的迷宫。
 */
export function generateKruskal(
  width: number,
  height: number,
  seed: number,
  rng: Rng,
): Maze {
  if (width <= 0 || height <= 0) {
    throw new RangeError(`generateKruskal: 维度必须 > 0，得到 ${width}x${height}`)
  }
  const builder = createBuilder(width, height)
  const n = width * height
  const parent = new Int32Array(n)
  const rank = new Uint8Array(n)
  for (let i = 0; i < n; i++) parent[i] = i

  // 构造边表：只枚举右、下邻居，这样每面内部墙只出现一次。
  const edges: Edge[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x + 1 < width) edges.push({ a: { x, y }, b: { x: x + 1, y } })
      if (y + 1 < height) edges.push({ a: { x, y }, b: { x, y: y + 1 } })
    }
  }

  // Fisher–Yates 洗牌（内联实现，避免再开一个数组）。
  for (let i = edges.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = edges[i] as Edge
    edges[i] = edges[j] as Edge
    edges[j] = tmp
  }

  for (let k = 0; k < edges.length; k++) {
    const e = edges[k] as Edge
    const ra = find(parent, idx(width, e.a.x, e.a.y))
    const rb = find(parent, idx(width, e.b.x, e.b.y))
    if (ra === rb) continue
    union(parent, rank, ra, rb)
    carveBetween(builder, e.a, e.b)
  }

  return {
    width,
    height,
    cellWalls: builder.walls,
    seed,
    algorithm: 'kruskal' satisfies AlgoId,
    start: { x: 0, y: 0 },
    goal: { x: width - 1, y: height - 1 },
  }
}

/** 带两遍路径压缩的 find。用迭代实现以避免栈增长。 */
function find(parent: Int32Array, i: number): number {
  let root = i
  while ((parent[root] as number) !== root) {
    root = parent[root] as number
  }
  let cur = i
  while ((parent[cur] as number) !== root) {
    const next = parent[cur] as number
    parent[cur] = root
    cur = next
  }
  return root
}

/** 按秩合并。 */
function union(parent: Int32Array, rank: Uint8Array, a: number, b: number): void {
  const ra = rank[a] as number
  const rb = rank[b] as number
  if (ra < rb) {
    parent[a] = b
  } else if (ra > rb) {
    parent[b] = a
  } else {
    parent[b] = a
    rank[a] = ra + 1
  }
}
