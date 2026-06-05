/**
 * 纯移动内核。
 *
 * Store 用不可变更新包裹这些函数，渲染器读取它们的输出。本文件不依赖
 * React、DOM 或 Canvas —— 每个函数都是纯粹的 `(输入) -> 输出`，可被
 * 属性测试直接驱动。
 *
 * 并发模型："同一时刻只有一次移动在进行"。`attemptMove` 在补间活跃
 * 期间拒绝启动新一次移动。这就是「快速点击不会穿墙」成为内核性质、
 * 而非输入层启发式的原因。
 */
import { type Cell, type Direction, type Maze, type Player, DIR_VEC } from './types'
import { hasWall, inBounds } from './grid'

/** 走一格所用的秒数。调过这个值使其在 60Hz 屏幕上感觉利落。 */
export const PLAYER_TWEEN_DURATION = 0.12

export type MoveResult =
  | { readonly kind: 'moved'; readonly to: Cell }
  | { readonly kind: 'blocked' }
  | { readonly kind: 'won'; readonly to: Cell }

/**
 * 尝试从 `from` 朝 `dir` 走一格。返回结构化结果，调用方据此更新状态、
 * 播放 "撞墙" 音效等等。
 *
 *   - `'moved'`：墙已打通，玩家已到达 `to`。
 *   - `'blocked'`：墙存在，玩家不移动。
 *   - `'won'`：这一步会落在终点格上。
 */
export function attemptMove(maze: Maze, from: Cell, dir: Direction): MoveResult {
  // `from` 越界时 `hasWall` 会读到 `undefined`、误判无墙并返回带越
  // 界 `to` 的 `'moved'`。在源头拒绝，让调用方不需要自己先
  // 校验 —— 这是 kernel 自我保护，而非运行时条件。
  if (!inBounds(maze.width, maze.height, from.x, from.y)) {
    return { kind: 'blocked' }
  }
  if (hasWall(maze.cellWalls, maze.width, from, dir)) {
    return { kind: 'blocked' }
  }
  const v = DIR_VEC[dir]
  const to: Cell = { x: from.x + v[0], y: from.y + v[1] }
  if (to.x === maze.goal.x && to.y === maze.goal.y) {
    return { kind: 'won', to }
  }
  return { kind: 'moved', to }
}

/**
 * 启动从 `from` 到 `to` 的补间。返回的对象归新 `Player` 所有，调用方
 * 不应修改它。
 *
 * `duration` 单位是秒。传 `0` 即可完全跳过动画（玩家在下一步瞬移到 `to`），
 * 这就是 `prefers-reduced-motion` 用户得到的体验。
 */
export function startTween(
  from: Cell,
  to: Cell,
  duration: number = PLAYER_TWEEN_DURATION,
): NonNullable<Player['tween']> {
  return { from, to, t: 0, duration }
}

/**
 * 把玩家的补间推进 `dt` 秒。若补间在这一步内完成，则清空它并把
 * `cell` 吸附到目的地。返回的是**新的** player 对象；输入永远不会被
 * 修改。
 *
 * `duration <= 0` 的补间视为已结束，下一次调用直接吸附 —— 即
 * `prefers-reduced-motion` 走的路径。
 */
export function stepTween(player: Player, dt: number): Player {
  if (!player.tween) return player
  const tween = player.tween
  if (tween.duration <= 0) {
    return {
      ...player,
      cell: tween.to,
      visualX: tween.to.x,
      visualY: tween.to.y,
      tween: null,
    }
  }
  const dtClamped = Math.max(0, Math.min(0.5, dt))
  const nextT = tween.t + dtClamped / tween.duration
  if (nextT >= 1) {
    return {
      ...player,
      cell: tween.to,
      visualX: tween.to.x,
      visualY: tween.to.y,
      tween: null,
    }
  }
  return {
    ...player,
    visualX: tween.from.x + (tween.to.x - tween.from.x) * nextT,
    visualY: tween.from.y + (tween.to.y - tween.from.y) * nextT,
    tween: { ...tween, t: nextT },
  }
}

/** 一个处于 `start`、朝南的全新玩家。 */
export function spawnPlayer(start: Cell): Player {
  return {
    cell: { x: start.x, y: start.y },
    visualX: start.x,
    visualY: start.y,
    tween: null,
    facing: 'S',
  }
}
