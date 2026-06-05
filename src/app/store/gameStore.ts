/**
 * 游戏状态 —— 唯一的 Zustand store。
 *
 * 为什么用 Zustand：游戏循环需要以每秒 60 次的频率读写玩家
 * 状态，又不能触发 React 重渲染。Zustand 的 `getState`/`setState`
 * API 正好是干这个的，而 `useGameStore(...)` 配合 selector 又能让
 * 组件走正常的订阅路径。
 *
 * store 包装了纯的移动内核（`@game/movement`）—— 它从不内联
 * move/tween 逻辑。这样内核可以独立测试，也可以把这个 store
 * 换成别的形态（比如 reducer）而不用动 `movement.ts`。
 */
import { create } from 'zustand'
import type { Direction, GameState, Maze } from '@game/types'
import {
  attemptMove as attemptMoveKernel,
  spawnPlayer,
  startTween,
  stepTween as stepTweenKernel,
} from '@game/movement'
import { prefersReducedMotion } from '../../util/a11y'

export type AttemptResult = 'moved' | 'blocked' | 'won' | 'ignored'

export interface GameStore extends Omit<GameState, 'maze'> {
  maze: Maze | null
  /** 替换迷宫并把玩家重生到新起点。 */
  setMaze: (maze: Maze) => void
  /**
   * 试着朝 `dir` 方向走一步。补间进行中或已经胜利时为 no-op。
   */
  attemptMove: (dir: Direction) => AttemptResult
  /** 把玩家的补间推进 `dt` 秒。 */
  step: (dt: number) => void
  /** 重置玩家和计数器，但不重新生成迷宫。 */
  resetPlayer: () => void
}

/** `startedAt` 用的墙钟源。测试里可以覆写。 */
export type Clock = () => number

let clock: Clock = () => Date.now()

/** 替换墙钟源 —— 给测试用。 */
export function setGameClock(c: Clock): void {
  clock = c
}

/** 恢复默认的（基于 `Date.now()` 的）时钟。 */
export function resetGameClock(): void {
  clock = () => Date.now()
}

export const useGameStore = create<GameStore>((set, get) => ({
  maze: null,
  player: spawnPlayer({ x: 0, y: 0 }),
  status: 'playing',
  moves: 0,
  startedAt: 0,

  setMaze: (maze) =>
    set({
      maze,
      player: spawnPlayer(maze.start),
      status: 'playing',
      moves: 0,
      startedAt: clock(),
    }),

  attemptMove: (dir) => {
    const s = get()
    if (!s.maze) return 'ignored'
    if (s.status === 'won') return 'ignored'
    if (s.player.tween) return 'ignored' // 补间进行中
    const r = attemptMoveKernel(s.maze, s.player.cell, dir)
    if (r.kind === 'blocked') return 'blocked'
    set({
      player: {
        ...s.player,
        cell: r.to,
        visualX: s.player.cell.x,
        visualY: s.player.cell.y,
        tween: startTween(
          s.player.cell,
          r.to,
          prefersReducedMotion() ? 0 : undefined,
        ),
        facing: dir,
      },
      moves: s.moves + 1,
      status: r.kind === 'won' ? 'won' : 'playing',
    })
    return r.kind === 'won' ? 'won' : 'moved'
  },

  step: (dt) => {
    const s = get()
    if (!s.player.tween) return
    set({ player: stepTweenKernel(s.player, dt) })
  },

  resetPlayer: () => {
    const s = get()
    if (!s.maze) return
    set({
      player: spawnPlayer(s.maze.start),
      status: 'playing',
      moves: 0,
      startedAt: clock(),
    })
  },
}))

// 供非 React 代码（游戏循环、测试）使用的便捷访问器。
export const getGame = () => useGameStore.getState()
export const setGame = (partial: Partial<GameStore>) => useGameStore.setState(partial)
