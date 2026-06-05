/**
 * 游戏的 RAF 循环。每一帧：
 *
 *   1. 读入方向输入。若非 null 且玩家处于空闲，就尝试移动。
 *      内核会拒绝补间中段的移动，这让"连点不会穿墙"成为代码
 *      的属性，而不是每个输入各自要做的启发式。
 *   2. 用本帧的 `dt` 推进补间。
 *   3. 重绘画布：blit 缓存的墙，然后叠加玩家。
 *
 * 循环由 `useEffect` 以命令式方式启停。它不持有 React 状态
 * —— 它变更的是 Zustand 仓库和画布。这让循环很轻（每帧不
 * 触发重渲染）并且可以独立测试。
 */
import type { MazeCanvasHandle } from './MazeCanvas'
import type { InputSource } from '../input/inputSource'
import { getGame } from '../app/store/gameStore'
import { readTheme } from './theme'
import { drawPlayer } from './playerRenderer'
import type { Direction } from '@game/types'

export interface GameLoopOptions {
  /**
   * 懒读当前输入源。每一帧调用一次，让调用方可以重新接线
   * （比如 Joystick 重新挂载后切换到新的 `InputSource`）而
   * 不用重启循环。返回 `null` 时本帧视为无输入。
   */
  getInput: () => InputSource | null
  getCanvas: () => MazeCanvasHandle | null
}

export interface GameLoop {
  /** 停掉循环。多次调用安全。 */
  stop: () => void
}

export function startGameLoop(opts: GameLoopOptions): GameLoop {
  let raf = 0
  let last = 0
  let running = true

  const tick = (now: number) => {
    if (!running) return
    const dt = last === 0 ? 0 : Math.min(0.1, (now - last) / 1000)
    last = now

    const game = getGame()
    if (game.maze && game.status === 'playing') {
      const input = opts.getInput()
      if (input) {
        const dir: Direction | null = input.read()
        if (dir) game.attemptMove(dir)
      }
    }
    // 复用上面那个快照。store 的 action 内部会自己 `get()`，
    // 所以传（略微过时的）快照也安全 —— 只是省掉一次
    // `getState()` 调用。
    if (dt > 0) game.step(dt)

    const canvas = opts.getCanvas()
    if (canvas) {
      // `getLayout()` 只用来判断 canvas 是否就绪 —— 真正的 layout 由
      // `redraw` 在每条渲染路径下重算后传进来（相机模式下它会把
      // `originX/Y` 改成 0，让玩家和墙共用世界坐标）。这里不能直接
      // 用闭包捕获的 `layout`：那是从 `getLayout()` 拿的"完整"布局，
      // 跟相机变换不兼容，会把玩家画到迷宫外。
      if (canvas.getLayout()) {
        // 每一帧重新读主题，这样玩家叠加层不用重启循环就能
        // 跟上主题切换。代价只是几次 `getComputedStyle` —— 跟
        // canvas 操作比起来可以忽略。
        const theme = readTheme()
        canvas.redraw((ctx, drawLayout) => {
          drawPlayer(ctx, drawLayout, getGame().player, theme)
        })
      }
    }

    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)

  return {
    stop() {
      if (!running) return
      running = false
      cancelAnimationFrame(raf)
    },
  }
}
