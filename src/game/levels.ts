/**
 * 关卡系统。
 *
 * 两种关卡：
 *
 *   1. **人工设计** —— 固定的二维字符串布局。解析器
 *      （`parseHandLayout`）会为每对相邻的开放格子清除之间的墙位，
 *      来凿通 `cellWalls` 数组。结果是一个完全可走的迷宫（可以
 *      含有环；人工关卡不要求是生成树）。
 *
 *   2. **模式** —— `procedural`（当前自由游玩）和 `endless`（每次
 *      通关后增大难度的过程化）。两者都在 `buildLevelMaze` 内分发。
 *
 * UI 对 `LEVELS` 中的每一项一视同仁：选一个，得到一个迷宫。
 * `procedural` / `endless` 这两条没有固定布局 —— 它们分别读取
 * 用户的算法 / 尺寸，或由难度计数推算。
 */
import { type AlgoId, type Cell, type Maze, Wall } from './types'
import { createRng } from './rng'
import { generateDfs } from './generators/dfs'
import { GENERATORS } from './registry'

export type LevelId = 'procedural' | 'endless' | 'level-1' | 'level-2' | 'level-3'

export type HandLevelId = Exclude<LevelId, 'procedural' | 'endless'>

export interface LevelMeta {
  readonly id: LevelId
  readonly name: string
}

export const LEVELS: readonly LevelMeta[] = [
  { id: 'procedural', name: '随机生成' },
  { id: 'endless', name: '无尽模式' },
  { id: 'level-1', name: '1. 十字路口' },
  { id: 'level-2', name: '2. 螺旋' },
  { id: 'level-3', name: '3. 迷宫盒' },
]

/** 人工设计的关卡，按 id 索引。 */
export const HAND_LEVELS: Readonly<Record<HandLevelId, readonly string[]>> = {
  'level-1': [
    '#######',
    '#S    #',
    '# ### #',
    '# # # #',
    '# #   #',
    '# # #G#',
    '#######',
  ],
  'level-2': [
    '#########',
    '#S      #',
    '# ##### #',
    '# #   # #',
    '# # # # #',
    '# # #G# #',
    '# # ### #',
    '# #     #',
    '#########',
  ],
  'level-3': [
    '###########',
    '#S        #',
    '# ####### #',
    '# #     # #',
    '# # ### # #',
    '# # # # # #',
    '# # # # # #',
    '# # # # #G#',
    '# #       #',
    '###########',
  ],
}

export const HAND_LEVEL_IDS: readonly HandLevelId[] = ['level-1', 'level-2', 'level-3']

/**
 * 把二维字符串布局转换为 `Maze`。每个字符含义如下：
 *
 *   - `'#'` —— 墙格（不可通行）。4 个墙位全置 1。
 *   - `' '` —— 开放地板。
 *   - `'S'` —— 起点格（同样开放）。
 *   - `'G'` —— 终点格（同样开放）。
 *
 * 通道对称凿通：若两个开放格子相邻，则两侧的墙位都被清除。
 */
export function parseHandLayout(layout: readonly string[]): Maze {
  const h = layout.length
  if (h === 0) throw new Error('空的人工布局')
  const w = (layout[0] as string).length
  if (w === 0) throw new Error('空的人工布局行')
  for (let y = 0; y < h; y++) {
    if ((layout[y] as string).length !== w) {
      throw new Error(
        `人工布局第 ${y} 行长度为 ${(layout[y] as string).length}，应为 ${w}`,
      )
    }
  }

  const walls = new Uint8Array(w * h).fill(Wall.All)
  const open = new Uint8Array(w * h) // 1 表示该格是开放的（地板 / 起点 / 终点）
  let start: Cell | null = null
  let goal: Cell | null = null

  for (let y = 0; y < h; y++) {
    const row = layout[y] as string
    for (let x = 0; x < w; x++) {
      const ch = row[x]
      if (ch === '#') continue
      open[y * w + x] = 1
      if (ch === 'S') {
        if (start !== null) {
          throw new Error(
            `人工布局含有多个 S —— 第一个在 (${start.x}, ${start.y})，第二个在 (${x}, ${y})`,
          )
        }
        start = { x, y }
      } else if (ch === 'G') {
        if (goal !== null) {
          throw new Error(
            `人工布局含有多个 G —— 第一个在 (${goal.x}, ${goal.y})，第二个在 (${x}, ${y})`,
          )
        }
        goal = { x, y }
      }
    }
  }
  if (start === null) throw new Error('人工布局缺少 S（起点）')
  if (goal === null) throw new Error('人工布局缺少 G（终点）')

  // 在相邻的开放格子之间凿通通道。我们只检查北向和西向邻居，这样每条
  // 通道只凿一次。初始状态（每格 `Wall.All`）下，被墙格包围的开放
  // 格会保留其所有墙位 —— 这正是我们想要的行为。
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (open[i] !== 1) continue
      if (x > 0) {
        const wi = y * w + (x - 1)
        if (open[wi] === 1) {
          walls[i] = (walls[i] as number) & ~Wall.W
          walls[wi] = (walls[wi] as number) & ~Wall.E
        }
      }
      if (y > 0) {
        const ni = (y - 1) * w + x
        if (open[ni] === 1) {
          walls[i] = (walls[i] as number) & ~Wall.N
          walls[ni] = (walls[ni] as number) & ~Wall.S
        }
      }
    }
  }

  return {
    width: w,
    height: h,
    cellWalls: walls,
    // 非生成器产出 —— 显式打上 'hand' 标签，方便消费方
    //（测试、调试覆盖层、未来的分析）把人工布局和生成布局区分开。
    algorithm: 'hand',
    start,
    goal,
  }
}

/** endless 模式起始尺寸（难度 = 0）。 */
export const ENDLESS_START_SIZE = 8
/** 每升一级难度时每边增加的格数。 */
export const ENDLESS_SIZE_STEP = 2
/** endless 模式尺寸上限，避免迷宫变得不可玩。 */
export const ENDLESS_MAX_SIZE = 60

/** 把难度计数映射为网格边长。 */
export function endlessSize(difficulty: number): number {
  return Math.min(
    ENDLESS_MAX_SIZE,
    ENDLESS_START_SIZE + Math.max(0, difficulty) * ENDLESS_SIZE_STEP,
  )
}

export interface BuildLevelOpts {
  algorithm: AlgoId
  size: number
  seed: number
  difficulty: number
}

/**
 * 为指定关卡生成迷宫。
 *
 *  - `procedural` —— 用用户的算法 + 尺寸和当前 seed。
 *  - `endless` —— 始终用 DFS，尺寸随难度增长。
 *  - 人工设计 —— 解析该关卡固定的布局。
 */
export function buildLevelMaze(level: LevelId, opts: BuildLevelOpts): Maze {
  if (level === 'procedural') {
    return GENERATORS[opts.algorithm](
      opts.size,
      opts.size,
      opts.seed,
      createRng(opts.seed),
    )
  }
  if (level === 'endless') {
    const n = endlessSize(opts.difficulty)
    return generateDfs(n, n, opts.seed, createRng(opts.seed))
  }
  return parseHandLayout(HAND_LEVELS[level])
}
