/**
 * MazeCanvas —— 游戏主 `<canvas>` 的 React 宿主。
 *
 * 职责:
 *   1. 挂载一个填满父容器的 `<canvas>`。
 *   2. 跟踪尺寸(ResizeObserver)和 DPR(`window.devicePixelRatio`)。
 *   3. 当 (maze, size, DPR) 变化时重新计算布局并重建墙缓存。
 *   4. 通过 ref 暴露一个 `redraw(overlay?)` 方法,让游戏循环
 *      可以在每帧重 blit 缓存、并可选地在上面再画玩家。
 *   5. **mobile 模式** + 大迷宫 (zoom≥1):启用 camera transform,
 *      玩家附近 7 格填满屏幕;父组件持有的 hook 写入 pan / zoom,
 *      redraw 在读端把 pan 夹紧到合法范围。`playerRenderer` 不用改
 *      —— 我们在 mobile 模式把 `drawPlayer` 的 `layout.originX/Y`
 *      强制为 0,抵消 `drawMaze` 的居中偏移,让叠加层在 camera
 *      transform 下走世界坐标。
 *
 * 组件本身**不**跑渲染循环 —— 那是游戏循环的活,所以即便
 * 一切静止迷宫也会持续绘制。组件只在自己的输入变化时才重绘。
 *
 * 视口手势(drag / pinch / wheel)由父组件的 `useViewportGestures`
 * 拥有 —— 它把 `canvasRef` / `panRef` / `zoomRef` 传进来,直接挂
 * 到 `<canvas>` 上。本组件只读这三个 ref,不写(pan 在 redraw
 * 里夹紧后回写,所以下次读到的就是合法值)。
 */
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react'
import type { Maze } from '@game/types'
import { type Area, type MazeLayout, computeMazeLayout, drawMaze } from './mazeRenderer'
import { type WallCache, blitWallCache, buildWallCache } from './wallCache'
import { type Theme } from './theme'
import type { ViewportMode } from '../app/hooks/useViewportMode'
import { useGameStore } from '../app/store/gameStore'
import { NEAR_VIEW_CELLS, clampPan, computeZoom, playerWorldCenter } from './viewport'

export interface MazeCanvasProps {
  /** 要渲染的迷宫。`null` 时只画背景。 */
  maze: Maze | null
  /**
   * 当前主题。把它作为 prop 传入(而不是组件内部读取),这样
   * 用户切换主题时缓存会重建 —— 缓存的墙位图里嵌了墙的颜色。
   */
  theme: Theme
  /**
   * 当前视口模式。`mobile` + 大迷宫(zoom≥1)时启用 camera transform;
   * 其余情形走 desktop 全图可见路径。
   */
  viewportMode: ViewportMode
  /** Hook 持有的 canvas ref —— 父组件传进来,事件挂这里。 */
  canvasRef: RefObject<HTMLCanvasElement | null>
  /** 当前 pan 偏移(屏幕像素,CSS px)。Hook 写,redraw 读并夹紧。 */
  panRef: { current: { x: number; y: number } }
  /** 当前 userZoom ∈ [MIN_ZOOM, MAX_ZOOM],与 baseZoom 相乘。 */
  zoomRef: { current: number }
}

export interface MazeCanvasHandle {
  /**
   * 重绘可见画布。如果给了 `overlay`，它会在墙缓存 blit 之后、
   * DPR 变换重新应用完之后被调用，所以叠加层可以用 CSS 像素
   * 坐标绘制。
   */
  redraw: (overlay?: (ctx: CanvasRenderingContext2D, layout: MazeLayout) => void) => void
  /** 读最近一次布局（CSS 像素）。 */
  getLayout: () => MazeLayout | null
  /** 读最近一次的墙缓存。 */
  getCache: () => WallCache | null
}

function readDpr(): number {
  return typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
}

export const MazeCanvas = forwardRef<MazeCanvasHandle, MazeCanvasProps>(function MazeCanvas(
  { maze, theme, viewportMode, canvasRef, panRef, zoomRef },
  ref,
) {
  const cacheRef = useRef<WallCache | null>(null)
  const layoutRef = useRef<MazeLayout | null>(null)
  // `maze` 也镜像到 ref:在相机模式下,`redraw` 需要绕过 stale
  // closure 拿到当前迷宫(墙缓存烘焙了 origin,跟相机变换不兼容,
  // 所以 `redraw` 直接用相机变换重画迷宫,这里必须读到最新 prop)。
  const mazeRef = useRef<Maze | null>(maze)
  useEffect(() => {
    mazeRef.current = maze
  }, [maze])
  // `dpr` 用 state(而不是 ref)以让 resize / cache / repaint
  // 这些 effect 在 DPR 变化时重跑 —— 比如窗口被拖到不同像素密度
  // 的屏幕之间。镜像的 ref 让命令式的 `redraw` 回调能读到最新值，
  // 又不必在每次 DPR 变化时重新创建回调。
  const [dpr, setDpr] = useState<number>(readDpr)
  const dprRef = useRef<number>(dpr)
  const themeRef = useRef<Theme>(theme)
  // 在 effect 里(而不是渲染体里)把 prop 镜像到 ref —— React
  // 并发渲染下,被丢弃的渲染如果直接改 ref,会让 ref 跟 prop
  // 不同步。这样做可以保持值正确。
  useEffect(() => {
    dprRef.current = dpr
  }, [dpr])
  useEffect(() => {
    themeRef.current = theme
  }, [theme])

  // 画布元素的 CSS 像素尺寸，用 state 跟踪以让缓存和布局在
  // 窗口尺寸变化时重建。初始是 1×1 占位(首帧时 ref 还是 null);
  // ResizeObserver 在挂载后会立刻把它纠正。
  const [size, setSize] = useState<Area>({ width: 1, height: 1 })
  // 镜像到 ref,让 `redraw` 命令式回调(及 pointer 事件)能读到
  // 最新尺寸,又不必把它们列进 useCallback 的依赖里。
  const sizeRef = useRef<Area>(size)
  useEffect(() => {
    sizeRef.current = size
  }, [size])

  // 尺寸 + DPR 跟踪。我们同时监听 `visualViewport`,因为有些 OS
  // 会在不触发 `resize` 的情况下改变 DPR(在两块屏幕之间拖动,
  // 或在移动 Safari 里缩放)。
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const measure = (): void => {
      const rect = canvas.getBoundingClientRect()
      const currentDpr = readDpr()
      setSize({ width: rect.width, height: rect.height })
      setDpr(currentDpr)
    }
    measure()

    const ro = new ResizeObserver(measure)
    ro.observe(canvas)
    window.addEventListener('resize', measure)
    window.visualViewport?.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
      window.visualViewport?.removeEventListener('resize', measure)
    }
    // canvasRef 是父组件传进来的稳定 RefObject,不参与重渲染;依赖
    // 它会触发不必要的 effect 重跑。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 把画布后备存储调成 CSS 尺寸 × DPR。
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const targetW = Math.max(1, Math.floor(size.width * dpr))
    const targetH = Math.max(1, Math.floor(size.height * dpr))
    if (canvas.width !== targetW) canvas.width = targetW
    if (canvas.height !== targetH) canvas.height = targetH
    // canvasRef 是父组件传进来的稳定 RefObject,不参与重渲染。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.width, size.height, dpr])

  // ----- mobile camera 状态 ---------------------------------------------
  //
  // `cameraEnabled` 是派生量,来自 (maze, size, viewportMode)。用
  // `useMemo` 算,而不是 state + effect —— 没必要走一遍 setState 的
  // 异步 commit。
  //
  // pan / zoom / pointer 事件全部由父组件的 `useViewportGestures`
  // 拥有,这里只读 `panRef.current` / `zoomRef.current`。
  const cameraEnabled = useMemo(
    () =>
      !!maze &&
      size.width > 0 &&
      size.height > 0 &&
      viewportMode === 'mobile' &&
      computeZoom(computeMazeLayout(maze, size), size, NEAR_VIEW_CELLS) >= 1,
    [maze, size, viewportMode],
  )

  // 当迷宫、布局、DPR 或主题变化时重建墙缓存。缓存里嵌了墙色,
  // 所以切主题相当于一次重渲染。缓存按**整个画布**的尺寸烘焙
  // (不是仅迷宫矩形),避免宽屏 / 横屏下迷宫被裁。
  useEffect(() => {
    if (!maze || size.width <= 0 || size.height <= 0) {
      cacheRef.current = null
      layoutRef.current = null
      return
    }
    const layout = computeMazeLayout(maze, size)
    layoutRef.current = layout
    cacheRef.current = buildWallCache(maze, size, dpr, theme)
  }, [maze, size, theme, dpr])

  // camera 开关切换时同步 cursor:开 → grab,关 → 内联清空。
  // 拖拽中的 'grabbing' 视觉由父组件 hook 拥有(它直接挂 pointer
  // 事件),这里不再参与。
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.style.cursor = cameraEnabled ? 'grab' : ''
  }, [cameraEnabled, canvasRef])

  // 把 `zoomRef.current` 镜像到 `data-user-zoom` 属性 ——
  // E2E smoke test 用这个 attribute 验证 HUD 按钮是否真的改了
  // `zoomRef`。`zoomRef` 是 ref,组件不会重渲染,所以用 rAF 在
  // 每帧把当前值刷到 dataset,测试里就能在按钮点击后立即读到。
  useEffect(() => {
    // 只在 dev 跑:这个 rAF 循环只服务 Playwright E2E smoke test
    // (`e2e/mobile-viewport.spec.ts` 读 `data-user-zoom` attribute),
    // 生产环境没有消费者,挂上空转浪费 CPU。
    if (!import.meta.env.DEV) return
    const canvas = canvasRef.current
    if (!canvas) return
    let raf = 0
    const sync = (): void => {
      canvas.dataset['userZoom'] = zoomRef.current.toFixed(3)
      raf = requestAnimationFrame(sync)
    }
    sync()
    return () => cancelAnimationFrame(raf)
    // canvasRef / zoomRef 都是父组件传进来的稳定 ref,只挂载时跑
    // 一次,卸载时清掉 rAF 循环。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ----- redraw ---------------------------------------------------------

  const redraw = useCallback(
    (overlay?: (ctx: CanvasRenderingContext2D, layout: MazeLayout) => void) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const currentDpr = dprRef.current
      const cache = cacheRef.current
      const layout = layoutRef.current
      if (cache) {
        if (cameraEnabled && layout) {
          // 相机模式不走墙缓存 —— 缓存烘焙了 origin(把迷宫居中),
          // 跟相机变换(world 坐标,无 origin)不兼容。改为用相机
          // 变换直接重画迷宫,让玩家和墙共用 world 坐标。
          const currentSize = sizeRef.current
          const player = useGameStore.getState().player
          const pw = playerWorldCenter(player, layout.cellSize)
          const baseZoom = computeZoom(layout, currentSize, NEAR_VIEW_CELLS)
          const zoom = baseZoom * zoomRef.current
          // Hook 写入原始 pan(无 maze / zoom 知识),这里 redraw
          // 才是知道所有几何参数的地方,在读端夹紧;回写到 panRef
          // 后,外部读到的也是同一个合法值,下一帧用户继续 drag
          // 就从合法范围继续累加,不会跳。
          const clamped = clampPan(
            { x: panRef.current.x, y: panRef.current.y },
            pw,
            zoom,
            currentSize,
            { width: layout.width, height: layout.height },
          )
          panRef.current = clamped
          const tx = (currentSize.width / 2 - pw.x * zoom + clamped.x) * currentDpr
          const ty = (currentSize.height / 2 - pw.y * zoom + clamped.y) * currentDpr
          ctx.setTransform(zoom * currentDpr, 0, 0, zoom * currentDpr, tx, ty)
          // 迷宫外的世界区域也要显式填 bg —— 相机变换后这些像素
          // 是可见的,不能依赖 CSS 兜底。
          ctx.fillStyle = themeRef.current.bg
          const worldScreenW = currentSize.width / zoom
          const worldScreenH = currentSize.height / zoom
          ctx.fillRect(
            -worldScreenW / 2 - 1,
            -worldScreenH / 2 - 1,
            layout.width + worldScreenW + 2,
            layout.height + worldScreenH + 2,
          )
          const mazeForDraw = mazeRef.current
          if (mazeForDraw) {
            drawMaze(
              ctx,
              mazeForDraw,
              { ...layout, originX: 0, originY: 0 },
              themeRef.current,
            )
          }
        } else {
          blitWallCache(ctx, cache)
        }
      } else {
        // 还没有迷宫 —— 只画背景。
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = themeRef.current.bg
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      }
      if (overlay && layout) {
        if (cameraEnabled) {
          // 相机变换已经在上面设好,直接画玩家。
          overlay(ctx, { ...layout, originX: 0, originY: 0 })
        } else {
          // desktop / zoom<1 路径:走纯 CSS 像素 + DPR 变换。
          ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0)
          overlay(ctx, layout)
        }
      }
    },
    [cameraEnabled, canvasRef, panRef, zoomRef],
  )

  useImperativeHandle(
    ref,
    () => ({
      redraw,
      getLayout: () => layoutRef.current,
      getCache: () => cacheRef.current,
    }),
    [redraw],
  )

  // 当喂给缓存的输入变化时重绘 —— 这样挂载 / 调整尺寸 / 换迷宫
  // / 切主题之后的第一帧就是对的,不用等游戏循环调我们。
  useEffect(() => {
    redraw()
  }, [redraw, maze, size, theme, dpr])

  return (
    <canvas
      ref={canvasRef}
      className="game-canvas"
      aria-label="迷宫游戏画布"
    />
  )
})

MazeCanvas.displayName = 'MazeCanvas'
