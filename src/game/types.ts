/**
 * 迷宫游戏内核的核心类型定义。
 *
 * 纯数据 —— 没有 React、没有 DOM、没有 Canvas。本文件中所有内容都设计
 * 为 `readonly` / `const`，让算法易于推理，也让测试构造起来毫不费力。
 *
 * 墙体位编码
 * ----------
 * 每个单元格的墙体用 4 位标志存放在一个 `Uint8Array` 里：
 *
 *   bit 0 (1) = 北墙存在
 *   bit 1 (2) = 东墙存在
 *   bit 2 (4) = 南墙存在
 *   bit 3 (8) = 西墙存在
 *
 * 位为 1 表示墙存在（不可通行），位为 0 表示墙被打通。新分配的迷宫所有
 * 位都为 1（`Wall.All`）。
 */

// 墙体位标志。用 `as const` 而非 `enum`，使本文件兼容 `erasableSyntaxOnly`。
export const Wall = {
  None: 0,
  N: 1,
  E: 2,
  S: 4,
  W: 8,
  All: 0b1111,
} as const
export type Wall = (typeof Wall)[keyof typeof Wall]

export type Direction = 'N' | 'E' | 'S' | 'W'

/** 沿指定方向移动一格的单位向量。 */
export const DIR_VEC: Readonly<Record<Direction, readonly [number, number]>> = {
  N: [0, -1],
  E: [1, 0],
  S: [0, 1],
  W: [-1, 0],
} as const

/** 每个基本方向的反方向。 */
export const OPPOSITE: Readonly<Record<Direction, Direction>> = {
  N: 'S',
  S: 'N',
  E: 'W',
  W: 'E',
} as const

export interface Cell {
  readonly x: number
  readonly y: number
}

export type AlgoId = 'dfs' | 'prim' | 'kruskal' | 'wilson'

/**
 * `Maze.algorithm` 的更宽取值。`'hand'` 标识布局来自人工编写的
 * 字符串（见 `parseHandLayout`），而非注册表里的生成器。生成器产出
 * 的迷宫 `algorithm` 总是四个 `AlgoId` 之一。
 */
export type MazeAlgo = AlgoId | 'hand'

/**
 * 不可变迷宫。`cellWalls` 是长度为 `width * height` 的行优先 `Uint8Array`；
 * `cellWalls[y * width + x]` 是该单元格的墙体位。`start` 和 `goal` 是与游戏
 * 相关的锚点；生成算法默认取 (0, 0) 和 (w-1, h-1)，但关卡定义可以覆盖。
 *
 * `seed` 只对生成器产出的迷宫有意义，因此是可选的 —— 人工关卡没有 seed。
 */
export interface Maze {
  readonly width: number
  readonly height: number
  readonly cellWalls: Uint8Array
  readonly seed?: number
  readonly algorithm: MazeAlgo
  readonly start: Cell
  readonly goal: Cell
}

/**
 * 玩家状态。字段在类型上可写，便于展开更新；但运行时玩家对象**绝不**
 * 被就地修改：每一次状态迁移（移动、补间推进、通关）都走 `stepTween` /
 * `attemptMove` / `spawnPlayer`，这些函数都返回全新的 `Player` 对象。
 * 请将传入的 player 视为只读。
 */
export interface Player {
  cell: Cell
  visualX: number
  visualY: number
  tween: { from: Cell; to: Cell; t: number; duration: number } | null
  facing: Direction
}

export type GameStatus = 'playing' | 'won'

export interface GameState {
  maze: Maze
  player: Player
  status: GameStatus
  moves: number
  startedAt: number
}
