/**
 * 网格基本操作，被所有生成器和寻路器共用。
 *
 * 迷宫以扁平的 `Uint8Array` 存放墙体位（见 `types.ts`）。本模块刻意轻量
 * 分配：DFS 和 BFS 的热循环会被调用上百万次，因此我们单独把 `width`
 * 作为参数传，而不是沿途携带 `Maze` 引用。
 */
import {
  type Cell,
  type Direction,
  DIR_VEC,
  OPPOSITE,
  Wall,
} from './types'

export const ALL_DIRS: readonly Direction[] = ['N', 'E', 'S', 'W']

/** 行优先的一维下标。 */
export function idx(width: number, x: number, y: number): number {
  return y * width + x
}

/** 坐标对的边界检查。 */
export function inBounds(width: number, height: number, x: number, y: number): boolean {
  return x >= 0 && x < width && y >= 0 && y < height
}

/** 表示 `dir` 方向的单位位。 */
export function wallBitFor(dir: Direction): Wall {
  switch (dir) {
    case 'N': return Wall.N
    case 'E': return Wall.E
    case 'S': return Wall.S
    case 'W': return Wall.W
  }
}

/** 把单位偏移转回所指的基本方向。 */
export function directionFromDelta(dx: number, dy: number): Direction {
  if (dx === 1) return 'E'
  if (dx === -1) return 'W'
  if (dy === 1) return 'S'
  return 'N'
}

/** 当墙位为 1（墙存在、不可通行）时返回 `true`。 */
export function hasWall(
  walls: Uint8Array,
  width: number,
  c: Cell,
  dir: Direction,
): boolean {
  return ((walls[idx(width, c.x, c.y)] as number) & wallBitFor(dir)) !== 0
}

/** 单元格的所有边界内邻居，按固定顺序返回。 */
export function neighbors(width: number, height: number, c: Cell): Cell[] {
  const out: Cell[] = []
  for (const dir of ALL_DIRS) {
    const v = DIR_VEC[dir]
    const nx = c.x + v[0]
    const ny = c.y + v[1]
    if (inBounds(width, height, nx, ny)) {
      out.push({ x: nx, y: ny })
    }
  }
  return out
}

/**
 * 生成器使用的可变工作副本。最终迷宫是把 `walls` 凿通后，再把数组交给
 * 不可变的 `Maze` 值。
 */
export interface MazeBuilder {
  width: number
  height: number
  walls: Uint8Array
}

export function createBuilder(width: number, height: number): MazeBuilder {
  return {
    width,
    height,
    walls: new Uint8Array(width * height).fill(Wall.All),
  }
}

/**
 * 打通两个**相邻**单元格之间的通道。若两格不相邻则抛出 —— 这是
 * 程序员错误，而非应被吞掉的运行时条件。
 */
export function carveBetween(builder: MazeBuilder, a: Cell, b: Cell): void {
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (Math.abs(dx) + Math.abs(dy) !== 1) {
    throw new Error(`carveBetween: ${JSON.stringify(a)} 和 ${JSON.stringify(b)} 不相邻`)
  }
  const dir = directionFromDelta(dx, dy)
  const opposite = OPPOSITE[dir]
  const w = wallBitFor(dir)
  const wo = wallBitFor(opposite)
  const ai = idx(builder.width, a.x, a.y)
  const bi = idx(builder.width, b.x, b.y)
  builder.walls[ai] = (builder.walls[ai] as number) & ~w
  builder.walls[bi] = (builder.walls[bi] as number) & ~wo
}
