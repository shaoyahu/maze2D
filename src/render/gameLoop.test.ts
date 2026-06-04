/**
 * 游戏循环契约测试 —— 锁定"overlay 必须用 redraw 传进来的 layout"
 * 这条不变量。
 *
 * 历史教训:相机模式下 `redraw` 会给 overlay 喂一个把 `originX/Y`
 * 改成 0 的 layout(让玩家和墙共用世界坐标);desktop 模式下喂的是
 * 完整 layout。两者不是同一个对象。如果 overlay 闭包捕获了
 * `getLayout()` 拿的"完整" layout 并忽略第二个参数,玩家在 mobile
 * 上就会被画到迷宫外 —— 这正是上一轮 mobile 截图错位的根因。
 *
 * 本测试钉死契约:overlay 拿到什么 layout,就必须把什么 layout
 * 透传给 `drawPlayer`,不能用自己的闭包版本。
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('./playerRenderer', () => ({
  drawPlayer: vi.fn(),
}))

import { startGameLoop } from './gameLoop'
import { drawPlayer } from './playerRenderer'
import { useGameStore } from '../app/store/gameStore'
import { parseHandLayout, HAND_LEVELS } from '@game/levels'
import { spawnPlayer } from '@game/movement'
import type { MazeLayout } from './mazeRenderer'

const LEVEL_1 = parseHandLayout(HAND_LEVELS['level-1'])

describe('gameLoop overlay uses layout passed by redraw, not a closed-over one', () => {
  let originalRaf: typeof globalThis.requestAnimationFrame
  let originalCancelRaf: typeof globalThis.cancelAnimationFrame
  let tickFn: ((now: number) => void) | null

  beforeEach(() => {
    useGameStore.setState({
      maze: null,
      player: spawnPlayer({ x: 0, y: 0 }),
      status: 'playing',
      moves: 0,
      startedAt: 0,
    })
    vi.mocked(drawPlayer).mockClear()
    tickFn = null
    originalRaf = globalThis.requestAnimationFrame
    originalCancelRaf = globalThis.cancelAnimationFrame
    globalThis.requestAnimationFrame = vi.fn(
      (cb: FrameRequestCallback): number => {
        tickFn = cb as (now: number) => void
        return 1
      },
    ) as typeof globalThis.requestAnimationFrame
    globalThis.cancelAnimationFrame = vi.fn() as typeof globalThis.cancelAnimationFrame
  })

  afterEach(() => {
    globalThis.requestAnimationFrame = originalRaf
    if (originalCancelRaf) {
      globalThis.cancelAnimationFrame = originalCancelRaf
    } else {
      delete (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame
    }
  })

  it('redraw 传进来的 layout 必须原样落到 drawPlayer', () => {
    // "完整" layout —— 模拟 desktop 路径 / `getLayout()` 返回值
    const closedOverLayout: MazeLayout = {
      cellSize: 57,
      originX: 2.5,
      originY: 100.5,
      width: 399,
      height: 285,
    }
    // "相机修改过" 的 layout —— 模拟 mobile 相机路径 redraw 喂进来的
    const redrawLayout: MazeLayout = {
      cellSize: 57,
      originX: 0,
      originY: 0,
      width: 399,
      height: 285,
    }

    const redrawFn = vi.fn()
    const canvas = {
      getLayout: vi.fn().mockReturnValue(closedOverLayout),
      redraw: redrawFn,
    }

    useGameStore.getState().setMaze(LEVEL_1)
    const loop = startGameLoop({
      getInput: () => null,
      getCanvas: () => canvas as never,
    })

    expect(tickFn).not.toBeNull()
    tickFn!(16)

    expect(redrawFn).toHaveBeenCalledTimes(1)
    const overlay = redrawFn.mock.calls[0]?.[0] as (
      ctx: CanvasRenderingContext2D,
      layout: MazeLayout,
    ) => void
    expect(typeof overlay).toBe('function')

    // 用 redraw 实际传的 layout 调一次 overlay
    overlay({} as CanvasRenderingContext2D, redrawLayout)

    expect(vi.mocked(drawPlayer)).toHaveBeenCalledTimes(1)
    const passedLayout = vi.mocked(drawPlayer).mock.calls[0]?.[1] as MazeLayout
    // 契约:drawPlayer 拿到的必须是 redraw 喂进来的那个 layout,
    // 而不是闭包里的"完整" layout。
    expect(passedLayout).toBe(redrawLayout)
    expect(passedLayout.originX).toBe(0)
    expect(passedLayout.originY).toBe(0)

    loop.stop()
  })
})
