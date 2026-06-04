/**
 * MazeCanvas 移动端 viewport 行为的契约测试。
 *
 * 关注的是组件**暴露的**可观察行为:
 *   - cursor 样式 (mobile + cameraEnabled → 'grab' / 'grabbing')
 *   - cursor 样式 (desktop 或 zoom<1 → 无内联 cursor)
 *   - redraw 时给 ctx 施加的 camera transform (mobile + cameraEnabled)
 *
 * jsdom 不带 canvas 实现,所以给 `HTMLCanvasElement.prototype.getContext`
 * 打了一个最小 mock —— 调用方需要的接口(`setTransform` /
 * `drawImage` / `fillRect` ...)都有,所有调用被 `vi.fn()` 记录下来,
 * 便于断言。`getBoundingClientRect` 同样 mock,固定画布尺寸让
 * `computeMazeLayout` / `computeZoom` 算出来的结果可预测。
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createRef, useEffect, type ReactElement, type RefObject } from 'react'
import { render, act } from '@testing-library/react'
import { MazeCanvas, type MazeCanvasHandle } from './MazeCanvas'
import { getGame, useGameStore } from '../app/store/gameStore'
import { parseHandLayout, HAND_LEVELS } from '@game/levels'
import { DARK_THEME } from './theme'
import { spawnPlayer } from '@game/movement'
import { useViewportGestures } from '../app/hooks/useViewportGestures'

// ----- canvas 2d context mock -------------------------------------------

interface MockContext {
  setTransform: ReturnType<typeof vi.fn>
  clearRect: ReturnType<typeof vi.fn>
  fillRect: ReturnType<typeof vi.fn>
  drawImage: ReturnType<typeof vi.fn>
  beginPath: ReturnType<typeof vi.fn>
  moveTo: ReturnType<typeof vi.fn>
  lineTo: ReturnType<typeof vi.fn>
  stroke: ReturnType<typeof vi.fn>
  fillStyle: string
  strokeStyle: string
  lineWidth: number
  lineCap: CanvasLineCap
  save: ReturnType<typeof vi.fn>
  restore: ReturnType<typeof vi.fn>
}

function makeMockContext(): MockContext {
  return {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineCap: 'butt',
    save: vi.fn(),
    restore: vi.fn(),
  }
}

// ----- ResizeObserver mock ----------------------------------------------

class MockResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

// ----- getBoundingClientRect override -----------------------------------

function mockCanvasSize(width: number, height: number): ReturnType<typeof vi.spyOn> {
  return vi
    .spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect')
    .mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: width,
      bottom: height,
      width,
      height,
      toJSON: () => ({}),
    } as DOMRect)
}

// ----- fixtures ---------------------------------------------------------

// 4x4 小迷宫 + 400x400 画布 → cellSize=100, zoom = 400/700 ≈ 0.57 (< 1)
const SMALL_MAZE = parseHandLayout([
  '####',
  '#SG#',
  '#  #',
  '####',
])

// 7x7 关卡 + 400x400 画布 → cellSize=57, zoom = 400/399 ≈ 1.0025 (> 1)
const LEVEL_1 = parseHandLayout(HAND_LEVELS['level-1'])

// 7x5 迷宫 + 400x800 画布 (taller) → cellSize=57, zoom = 400/399 ≈ 1.0025 (> 1)。
// 宽度方向 maze 填满 (399 ≈ 400),高度方向留 514px 空间 → ty pan 有 range。
// 玩家起点 (1, 1),E 一格到 (2, 1) 是开放的。
const PAN_MAZE = parseHandLayout([
  '#######',
  '#S    #',
  '#     #',
  '#    G#',
  '#######',
])

// ----- 全局 mock / setup -----------------------------------------------

const originalResizeObserver = (globalThis as { ResizeObserver?: unknown }).ResizeObserver

beforeEach(() => {
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = MockResizeObserver
  // 重置 game store:把玩家放回起点,迷宫设好,清掉 tween。
  useGameStore.setState({
    maze: null,
    player: spawnPlayer({ x: 0, y: 0 }),
    status: 'playing',
    moves: 0,
    startedAt: 0,
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  if (originalResizeObserver === undefined) {
    delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver
  } else {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = originalResizeObserver
  }
})

// ----- viewport refs helper ---------------------------------------------
//
// Hook-owned refs are now passed into MazeCanvas as props. Each test gets
// fresh refs from this helper, then wires `canvasRef.current` to the actual
// <canvas> DOM node after render (mirroring how the real App + hook would
// attach in production via `ref={canvasRef}`).
function makeRefs(): {
  canvasRef: RefObject<HTMLCanvasElement | null>
  panRef: { current: { x: number; y: number } }
  zoomRef: { current: number }
} {
  return {
    canvasRef: { current: null },
    panRef: { current: { x: 0, y: 0 } },
    zoomRef: { current: 1 },
  }
}

// ----- cursor 行为 ----------------------------------------------------

describe('MazeCanvas cursor (mobile + cameraEnabled)', () => {
  it('mobile + 大迷宫 (zoom>1): cursor 默认是 grab', () => {
    mockCanvasSize(400, 400)
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(makeMockContext())
    const ref = createRef<MazeCanvasHandle>()
    const refs = makeRefs()
    render(
      <MazeCanvas
        ref={ref}
        canvasRef={refs.canvasRef}
        panRef={refs.panRef}
        zoomRef={refs.zoomRef}
        maze={LEVEL_1}
        theme={DARK_THEME}
        viewportMode="mobile"
      />,
    )
    refs.canvasRef.current = document.querySelector('canvas') as HTMLCanvasElement
    const canvas = refs.canvasRef.current
    expect(canvas.style.cursor).toBe('grab')
  })

})

describe('MazeCanvas cursor (cameraEnabled = false)', () => {
  it('mobile + 小迷宫 (zoom<1): 不启用 camera, cursor 不内联设置', () => {
    mockCanvasSize(400, 400)
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(makeMockContext())
    const ref = createRef<MazeCanvasHandle>()
    const refs = makeRefs()
    render(
      <MazeCanvas
        ref={ref}
        canvasRef={refs.canvasRef}
        panRef={refs.panRef}
        zoomRef={refs.zoomRef}
        maze={SMALL_MAZE}
        theme={DARK_THEME}
        viewportMode="mobile"
      />,
    )
    refs.canvasRef.current = document.querySelector('canvas') as HTMLCanvasElement
    const canvas = refs.canvasRef.current
    expect(canvas.style.cursor).toBe('')
  })

  it('desktop 模式: cursor 不内联设置', () => {
    mockCanvasSize(400, 400)
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(makeMockContext())
    const ref = createRef<MazeCanvasHandle>()
    const refs = makeRefs()
    render(
      <MazeCanvas
        ref={ref}
        canvasRef={refs.canvasRef}
        panRef={refs.panRef}
        zoomRef={refs.zoomRef}
        maze={LEVEL_1}
        theme={DARK_THEME}
        viewportMode="desktop"
      />,
    )
    refs.canvasRef.current = document.querySelector('canvas') as HTMLCanvasElement
    const canvas = refs.canvasRef.current
    expect(canvas.style.cursor).toBe('')
  })
})

// ----- camera transform 行为 ------------------------------------------

describe('MazeCanvas camera transform (mobile + cameraEnabled)', () => {
  // PAN_MAZE (7x5) + 400x800 画布:
  //   cellSize=57, zoom = 400/(7*57) ≈ 1.0025 (> 1, camera on)
  //   宽度方向 maze * zoom ≈ 400(填满,panX 退化);
  //   高度方向 maze * zoom ≈ 285(留 514px 空间,panY 有 range)。
  //   玩家起点 (1, 1):visualX=1, visualY=1, playerWorld = (85.5, 85.5)
  it('redraw 给 ctx 施加 camera transform, scale = zoom * dpr, 把玩家放屏幕中心', () => {
    mockCanvasSize(400, 800)
    const ctx = makeMockContext()
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(ctx)
    const ref = createRef<MazeCanvasHandle>()
    const refs = makeRefs()

    act(() => {
      useGameStore.getState().setMaze(PAN_MAZE)
    })

    render(
      <MazeCanvas
        ref={ref}
        canvasRef={refs.canvasRef}
        panRef={refs.panRef}
        zoomRef={refs.zoomRef}
        maze={PAN_MAZE}
        theme={DARK_THEME}
        viewportMode="mobile"
      />,
    )
    refs.canvasRef.current = document.querySelector('canvas') as HTMLCanvasElement

    act(() => {
      ref.current?.redraw(() => {
        /* overlay 留空,只关心 setTransform */
      })
    })

    // 最后一次 setTransform 是 camera transform:
    //   scale = zoom * dpr = (400 / (7 * 57)) * 1 ≈ 1.002506
    //   tx = (200 - 85.5 * 1.002506 + 0) * 1 ≈ 114.286
    //   ty = (400 - 85.5 * 1.002506 + 0) * 1 ≈ 314.286
    const lastSetTransform = ctx.setTransform.mock.calls.at(-1) as number[]
    expect(lastSetTransform).toBeDefined()
    expect(lastSetTransform[0]).toBeCloseTo(1.002506, 4)
    expect(lastSetTransform[3]).toBeCloseTo(1.002506, 4)
    expect(lastSetTransform[4]).toBeCloseTo(114.286, 1)
    expect(lastSetTransform[5]).toBeCloseTo(314.286, 1)
  })

  // 关键 BUG FIX 回归测试:玩家可以移动而 pan 保持非零 —— 老的
  // "playerCell 变 → panRef = (0,0)" 副作用被删了。redraw 在
  // 读端 clampPan,所以即便用户的 pan 落在合法 range 内,玩家
  // 行走时相机不会突然居中。
  it('player can move while pan is non-zero (the "center camera" bug is fixed)', () => {
    mockCanvasSize(400, 800)
    const ctx = makeMockContext()
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(ctx)
    const ref = createRef<MazeCanvasHandle>()
    const refs = makeRefs()

    act(() => {
      useGameStore.getState().setMaze(PAN_MAZE)
    })
    render(
      <MazeCanvas
        ref={ref}
        canvasRef={refs.canvasRef}
        panRef={refs.panRef}
        zoomRef={refs.zoomRef}
        maze={PAN_MAZE}
        theme={DARK_THEME}
        viewportMode="mobile"
      />,
    )
    refs.canvasRef.current = document.querySelector('canvas') as HTMLCanvasElement

    // 直接通过 ref 注入 pan(模拟 hook 在 pointermove 里写的值)。
    act(() => {
      refs.panRef.current = { x: 0, y: 50 }
    })

    // 玩家往 E 走一步 (cell 1,1 → 2,1),step 把补间推进到底。
    act(() => {
      const result = getGame().attemptMove('E')
      expect(result).toBe('moved')
      getGame().step(0.2)
    })

    act(() => {
      ref.current?.redraw(() => {})
    })

    // 没有了"playerCell → pan reset"副作用,redraw 看到的
    // panY = 50,clampPan 在 PAN_MAZE/400x800 维度下基本透传
    //   ty = (400 - playerWorld.y * zoom + clamped.y) * dpr
    //   playerWorld.y = 1.5 * 57 = 85.5(玩家仍在 y=1 行),clamped.y ≈ 50
    //   ty ≈ 400 - 85.5 * 1.002506 + 50 ≈ 364.286
    // 关键断言:ty 严格大于"pan=0 时的 314.286" —— 任何 pan
    // 残留都会让 redraw 的 ty > 314。
    const last = ctx.setTransform.mock.calls.at(-1) as number[]
    const ty = last[5] as number
    expect(ty).toBeGreaterThan(314)
  })

  // 关键契约:相机 setTransform 把哪个玩家放到屏幕中心,必须
  // 跟 overlay 实际拿到的是同一个 `(cell, visualX/Y)`。如果两边
  // 读到的是 store 里不同的状态(比如中间隔了一次 setMaze /
  // attemptMove),画出来的玩家就会偏离中心 —— 用户的手机截图
  // 正是这个症状(玩家被画到迷宫下方)。这条测试直接比较:
  //   1. 从最后一次 setTransform 的 tx 反解出相机的 pw
  //   2. 从 overlay 闭包里 getGame().player 读到的 visualX/Y
  // 二者必须落在同一格。
  it('redraw 时相机 setTransform 的目标玩家 跟 overlay 拿到的 player 是同一个 cell', () => {
    mockCanvasSize(400, 800)
    const ctx = makeMockContext()
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(ctx)
    const ref = createRef<MazeCanvasHandle>()
    const refs = makeRefs()

    act(() => {
      useGameStore.getState().setMaze(PAN_MAZE)
    })
    render(
      <MazeCanvas
        ref={ref}
        canvasRef={refs.canvasRef}
        panRef={refs.panRef}
        zoomRef={refs.zoomRef}
        maze={PAN_MAZE}
        theme={DARK_THEME}
        viewportMode="mobile"
      />,
    )
    refs.canvasRef.current = document.querySelector('canvas') as HTMLCanvasElement

    // 1. 收集 overlay 实际拿到的玩家。
    let overlayVisual: { x: number; y: number } | null = null
    act(() => {
      ref.current?.redraw(() => {
        const p = getGame().player
        overlayVisual = { x: p.visualX, y: p.visualY }
      })
    })
    expect(overlayVisual).toEqual({ x: 1, y: 1 })

    // 2. 从 setTransform 反解出相机的 pw。
    //    最后一次 setTransform = (zoom*dpr, 0, 0, zoom*dpr, tx, ty)
    //    tx = (W/2 - pw.x*zoom) * dpr  →  pw.x = (W/2*dpr - tx) / (zoom*dpr)
    const last = ctx.setTransform.mock.calls.at(-1) as number[]
    const a = last[0] as number // = zoom * dpr
    const e = last[4] as number // tx
    const f = last[5] as number // ty
    const W = 400
    const H = 800
    const dpr = 1
    const zoom = a / dpr
    const pwX = (W / 2 - e / dpr) / zoom
    const pwY = (H / 2 - f / dpr) / zoom

    // 3. 用当前 canvas 暴露的 layout.cellSize 算 player 的世界中心。
    const layout = ref.current?.getLayout()
    expect(layout).not.toBeNull()
    const cellSize = layout!.cellSize
    const expectedX = (overlayVisual!.x + 0.5) * cellSize
    const expectedY = (overlayVisual!.y + 0.5) * cellSize

    // 4. 相机目标 == overlay 玩家(同 cell,误差 < 0.5 像素)。
    expect(pwX).toBeCloseTo(expectedX, 0)
    expect(pwY).toBeCloseTo(expectedY, 0)
  })

  // 回归测试:相机模式下墙缓存跟相机变换不兼容(缓存里 originX/Y
  // 已烘焙,玩家用 world 坐标)—— 修复后 redraw 必须在相机路径上
  // 跳过 blitWallCache,改用相机变换重画迷宫。
  it('相机模式下不走墙缓存(避免 origin 烘焙 vs world 坐标冲突)', () => {
    mockCanvasSize(400, 800)
    const ctx = makeMockContext()
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(ctx)
    const ref = createRef<MazeCanvasHandle>()
    const refs = makeRefs()

    act(() => {
      useGameStore.getState().setMaze(PAN_MAZE)
    })
    render(
      <MazeCanvas
        ref={ref}
        canvasRef={refs.canvasRef}
        panRef={refs.panRef}
        zoomRef={refs.zoomRef}
        maze={PAN_MAZE}
        theme={DARK_THEME}
        viewportMode="mobile"
      />,
    )
    refs.canvasRef.current = document.querySelector('canvas') as HTMLCanvasElement

    // mount 后的首次重绘会用 1×1 占位画布(那时 ResizeObserver
    // 还没 fire),这条不在我们关心的范围。清掉 spy,只断言相机
    // 模式下的显式 redraw。
    ctx.drawImage.mockClear()

    act(() => {
      ref.current?.redraw(() => {})
    })

    // 修复前:blitWallCache → ctx.drawImage 被调用
    // 修复后:相机模式走 drawMaze,drawImage 不被调用
    expect(ctx.drawImage).not.toHaveBeenCalled()
  })

  // 契约:zoomRef.current 必须作为乘子进入相机变换的 scale,不能只
  // 用 baseZoom。我们这条直接用 setTransform 的 scale 值反解:
  //   scale = baseZoom * userZoom = 1.0025 * 2 ≈ 2.005。
  // 任何把 zoomRef 漏接的回归会让 scale 退到 1.0025,这条会失败。
  it('zoomRef.current multiplies baseZoom in the camera transform scale', () => {
    mockCanvasSize(400, 800)
    const ctx = makeMockContext()
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(ctx)
    const ref = createRef<MazeCanvasHandle>()
    const refs = makeRefs()

    act(() => {
      useGameStore.getState().setMaze(PAN_MAZE)
    })
    render(
      <MazeCanvas
        ref={ref}
        canvasRef={refs.canvasRef}
        panRef={refs.panRef}
        zoomRef={refs.zoomRef}
        maze={PAN_MAZE}
        theme={DARK_THEME}
        viewportMode="mobile"
      />,
    )
    refs.canvasRef.current = document.querySelector('canvas') as HTMLCanvasElement

    act(() => {
      refs.zoomRef.current = 2
    })

    act(() => {
      ref.current?.redraw(() => {})
    })

    const last = ctx.setTransform.mock.calls.at(-1) as number[]
    expect(last[0]).toBeCloseTo(2.005, 2)
    expect(last[3]).toBeCloseTo(2.005, 2)
  })
})

describe('MazeCanvas prop-driven (canvasRef / panRef / zoomRef)', () => {
  it('forwards canvasRef to the <canvas> element so the parent hook can attach listeners', () => {
    mockCanvasSize(400, 800)
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(makeMockContext())
    // 用一个 Host 组件把 hook 跟 MazeCanvas 连起来,然后断言 hook
    // 拿到的 canvasRef.current 确实指向真实的 <canvas> DOM 元素。
    // 这模拟了 App.tsx 要做的接线方式。
    let attached: HTMLCanvasElement | null = null
    function Host(): ReactElement {
      const vp = useViewportGestures({ enabled: true })
      useEffect(() => {
        attached = vp.canvasRef.current
      })
      return (
        <MazeCanvas
          ref={createRef<MazeCanvasHandle>()}
          canvasRef={vp.canvasRef}
          panRef={vp.panRef}
          zoomRef={vp.zoomRef}
          maze={LEVEL_1}
          theme={DARK_THEME}
          viewportMode="mobile"
        />
      )
    }
    render(<Host />)
    expect(attached).not.toBeNull()
    expect(attached!.tagName).toBe('CANVAS')
  })
})
