/**
 * `buildWallCache` 的单元测试 —— 锁定缓存的契约,特别是 Task 9
 * 那个 follow-up 修复:
 *
 * 1. `nativeWidth / nativeHeight` = `area × dpr`(整个可见画布),
 *    **不**是迷宫矩形 —— 这样 mobile-portrait 下迷宫超出矩形
 *    边界的部分不会被裁。
 * 2. 位图在烘焙迷宫前先用 `theme.bg` 填满整个 area —— 切主题时
 *    主画布不会闪现旧色。
 * 3. 缓存里的 `layout` 等于同一次 `computeMazeLayout(maze, area)` 的
 *    结果 —— 调用方拿到的 layout 跟位图绘制时使用的 layout 一致。
 *
 * jsdom 既不提供 `OffscreenCanvas` 也不提供 2D 上下文,所以我们对
 * `HTMLCanvasElement.prototype.getContext` 打 spy、记录上下文调用。
 * 剩下的就是根据 mock 出的 ctx 调用列表做断言。
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { buildWallCache } from './wallCache'
import { computeMazeLayout } from './mazeRenderer'
import { parseHandLayout } from '@game/levels'
import { DARK_THEME } from './theme'

interface MockCtx {
  setTransform: ReturnType<typeof vi.fn>
  fillRect: ReturnType<typeof vi.fn>
  beginPath: ReturnType<typeof vi.fn>
  moveTo: ReturnType<typeof vi.fn>
  lineTo: ReturnType<typeof vi.fn>
  stroke: ReturnType<typeof vi.fn>
  fill: ReturnType<typeof vi.fn>
  fillStyle: string
  strokeStyle: string
  lineWidth: number
  lineCap: CanvasLineCap
}

function makeMockCtx(): MockCtx {
  return {
    setTransform: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineCap: 'butt',
  }
}

const originalGetContext = HTMLCanvasElement.prototype.getContext

beforeEach(() => {
  // jsdom 默认没有 OffscreenCanvas —— wallCache.createBitmap 的
  // `typeof OffscreenCanvas !== 'undefined'` 会判定失败,自动回退
  // 到游离的 `<canvas>`。这里我们让 getContext 返回一个可追踪的
  // mock ctx。
  HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(makeMockCtx())
})

afterEach(() => {
  HTMLCanvasElement.prototype.getContext = originalGetContext
  vi.restoreAllMocks()
})

// 4x4 迷宫 + 400x400 画布 → 布局 cellSize=100、矩形 400x400(填满
// area,无居中偏移)。
const MAZE_FILL_AREA = parseHandLayout([
  '####',
  '#SG#',
  '#  #',
  '####',
])

// 8x4 迷宫在 800x200 画布里:cellSize=25,矩形 200x100,跟 area
// 800x200 差 4x。位图必须按 800x200 烘焙,不能按 200x100 烘焙。
const MAZE_TALL_ASPECT = parseHandLayout([
  '########',
  '#S     #',
  '#     G#',
  '########',
])

describe('buildWallCache', () => {
  it('nativeWidth / nativeHeight = area × dpr(不是迷宫矩形)', () => {
    // 8x4 迷宫在 800x200 里 cellSize=25、矩形 200x100。如果回退到
    // 用 maze rect 烘焙,nativeWidth/Height 会是 200/100(× dpr);
    // 我们要它跟 area(800/200)对得上。
    const cache = buildWallCache(MAZE_TALL_ASPECT, { width: 800, height: 200 }, 2, DARK_THEME)
    expect(cache.nativeWidth).toBe(1600)
    expect(cache.nativeHeight).toBe(400)
  })

  it('nativeWidth / nativeHeight 按 round(area × dpr) 取整', () => {
    // dpr=1.5 在 width=101.4 上 → 152.1 → round = 152(不是 151 也不是 153)
    const cache = buildWallCache(MAZE_FILL_AREA, { width: 101.4, height: 50 }, 1.5, DARK_THEME)
    expect(cache.nativeWidth).toBe(Math.round(101.4 * 1.5))
    expect(cache.nativeHeight).toBe(Math.round(50 * 1.5))
  })

  it('area 极小时仍给出至少 1×1 的位图(Math.max 兜底)', () => {
    // 0.4 × 1 = 0.4 → round = 0 → Math.max(1, 0) = 1
    const cache = buildWallCache(MAZE_FILL_AREA, { width: 0.4, height: 0.4 }, 1, DARK_THEME)
    expect(cache.nativeWidth).toBe(1)
    expect(cache.nativeHeight).toBe(1)
  })

  it('烘焙前先用 theme.bg 填满整个 area(不依赖 CSS 兜底)', () => {
    // 8x4 迷宫在 800x200 里矩形 200x100,居中后 origin=(300, 50)。
    // 位图填的应该是 (0, 0, 800, 200) —— 比矩形大得多,这条测试
    // 专门钉住"位图按 area 填底"这个契约。
    const area = { width: 800, height: 200 }
    const ctx = makeMockCtx()
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(ctx)
    buildWallCache(MAZE_TALL_ASPECT, area, 1, DARK_THEME)

    const bgCall = ctx.fillRect.mock.calls.find(
      (c) =>
        c[0] === 0 &&
        c[1] === 0 &&
        c[2] === area.width &&
        c[3] === area.height,
    )
    expect(bgCall).toBeDefined()
  })

  it('ctx 先 setTransform(dpr, ...) 再 fillRect —— 撤销 DPR,让 drawMaze 用 CSS 像素画', () => {
    const ctx = makeMockCtx()
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(ctx)
    buildWallCache(MAZE_TALL_ASPECT, { width: 800, height: 200 }, 2, DARK_THEME)
    expect(ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0)
  })

  it('返回的 layout 等于同一次 computeMazeLayout 的结果', () => {
    const area = { width: 800, height: 200 }
    const cache = buildWallCache(MAZE_TALL_ASPECT, area, 1, DARK_THEME)
    expect(cache.layout).toEqual(computeMazeLayout(MAZE_TALL_ASPECT, area))
  })
})
