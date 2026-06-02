/**
 * Randomized Kruskal's algorithm.
 *
 * Start with every cell as its own component. Shuffle the list of
 * internal walls. For each wall, if the two cells belong to different
 * components, carve the wall and union the components.
 *
 * With path-compressing Union-Find this is essentially O((V+E) α(V))
 * — i.e. linear for any practical maze size. The output distribution
 * is the same uniform spanning tree as Prim.
 */
import { type AlgoId, type Cell, type Maze } from '../types'
import type { Rng } from '../rng'
import { carveBetween, createBuilder, idx } from '../grid'

interface Edge {
  a: Cell
  b: Cell
}

export function generateKruskal(
  width: number,
  height: number,
  seed: number,
  rng: Rng,
): Maze {
  if (width <= 0 || height <= 0) {
    throw new RangeError(`generateKruskal: dimensions must be > 0, got ${width}x${height}`)
  }
  const builder = createBuilder(width, height)
  const n = width * height
  const parent = new Int32Array(n)
  const rank = new Uint8Array(n)
  for (let i = 0; i < n; i++) parent[i] = i

  // Build edge list: only right and down neighbors (each internal wall once).
  const edges: Edge[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x + 1 < width) edges.push({ a: { x, y }, b: { x: x + 1, y } })
      if (y + 1 < height) edges.push({ a: { x, y }, b: { x, y: y + 1 } })
    }
  }

  // Fisher–Yates shuffle (inlined to avoid materializing a second copy).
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

/** Find with two-pass path compression. Iterative to avoid stack growth. */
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

/** Union by rank. */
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
