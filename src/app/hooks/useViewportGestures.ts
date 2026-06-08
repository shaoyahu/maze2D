/**
 * Mobile canvas viewport 状态 + 手势。
 *
 * 拥有:
 *   - canvasRef — 给 <canvas> 元素用,事件挂这里
 *   - panRef / zoomRef — 当前 pan 偏移(屏幕 px)和 userZoom 乘子
 *   - setZoom / recenter / resetPan — 命令式控制
 *
 * 完全不用 React state(60Hz redraw 不该让 React 树重渲染),只读 ref;
 * MazeCanvas 在 redraw 回调里 `panRef.current` / `zoomRef.current`。
 *
 * 当 `enabled === false`(桌面 / 小迷宫)时 hook 空跑 —— refs 保持
 * (0,0) / 1,任何 setZoom / recenter / resetPan 调用都无副作用,
 * 也不挂任何事件。
 */
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import { MIN_ZOOM, MAX_ZOOM, clampZoom, zoomAroundPoint } from '../../render/viewport'

export interface ViewportGestures {
  /** Hook 自己持有的 canvas ref —— App 把它传给 MazeCanvas。 */
  canvasRef: RefObject<HTMLCanvasElement | null>
  /** 当前 pan 偏移(屏幕像素,CSS px)。 */
  panRef: { current: { x: number; y: number } }
  /** 当前 userZoom ∈ [MIN_ZOOM, MAX_ZOOM]。 */
  zoomRef: { current: number }
  /** 绝对设置 zoom,内部 clampZoom。 */
  setZoom: (next: number) => void
  /** pan → 0,zoom → 1。回中按钮 / 双击 / 迷宫变 用。 */
  recenter: () => void
  /** pan → 0,zoom 不动。重新开始 按钮 用。 */
  resetPan: () => void
}

export function useViewportGestures(opts: { enabled: boolean }): ViewportGestures {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const panRef = useRef({ x: 0, y: 0 })
  const zoomRef = useRef(1)

  const setZoom = useCallback((next: number) => {
    if (!opts.enabled) return
    zoomRef.current = clampZoom(next, MIN_ZOOM, MAX_ZOOM)
  }, [opts.enabled])

  const recenter = useCallback(() => {
    panRef.current = { x: 0, y: 0 }
    zoomRef.current = 1
  }, [])

  const resetPan = useCallback(() => {
    panRef.current = { x: 0, y: 0 }
  }, [])

  // Pointer-driven viewport gestures: 1 finger = drag, 2 fingers = pinch zoom.
  // All current pointers on the canvas are tracked in a Map so the 2-pointer
  // branch can compute midpoint + distance without losing either finger's
  // position when events arrive interleaved. Clamping is delegated to the
  // redraw path (`MazeCanvas.redraw` calls `clampPan` on read), so this
  // handler stays free of store / layout / canvas-size knowledge (except
  // for the canvas size needed by `zoomAroundPoint` to anchor the zoom,
  // which is cached in `cachedRect` and refreshed on every `pointerdown`
  // to avoid per-event layout thrash from `getBoundingClientRect()` on
  // the 60-120Hz pointermove / wheel streams).
  useEffect(() => {
    if (!opts.enabled) return
    const canvas = canvasRef.current
    if (!canvas) return

    // All current pointers on the canvas, keyed by pointerId.
    const pointers = new Map<number, { x: number; y: number }>()
    // Drag state (only when 1 active pointer).
    let lastX = 0
    let lastY = 0
    // Pinch state (only when 2 active pointers).
    let startDist = 0
    let startMid: { x: number; y: number } | null = null
    let startPan: { x: number; y: number } = { x: 0, y: 0 }
    let startZoom = 1

    // Cached canvas rect. `getBoundingClientRect()` is a layout-thrashing
    // call (forces synchronous layout), so we sample it at gesture start
    // and refresh it on every `pointerdown` (the most reliable "something
    // might have changed" signal we already have) — then reuse the cached
    // value throughout the 60-120Hz pointermove / wheel streams. Trade-off:
    // if the canvas resizes mid-gesture, the gesture keeps using the size
    // from the last pointerdown until pointerup. A pinch / wheel burst
    // typically lasts <500ms, and the canvas only resizes on window resize
    // (which does not interleave with pointer events), so this is safe in
    // practice.
    let cachedRect: { width: number; height: number } = { width: 1, height: 1 }
    const refreshRect = (): void => {
      const r = canvas.getBoundingClientRect()
      cachedRect = { width: r.width || 1, height: r.height || 1 }
    }
    refreshRect()  // initial sample

    const mid = (): { x: number; y: number; dist: number } | null => {
      if (pointers.size < 2) return null
      const pts = [...pointers.values()]
      const dx = pts[0]!.x - pts[1]!.x
      const dy = pts[0]!.y - pts[1]!.y
      return {
        x: (pts[0]!.x + pts[1]!.x) / 2,
        y: (pts[0]!.y + pts[1]!.y) / 2,
        dist: Math.hypot(dx, dy),
      }
    }

    const onDown = (e: PointerEvent): void => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      try { canvas.setPointerCapture(e.pointerId) } catch { /* jsdom: not implemented */ }
      refreshRect()
      if (pointers.size === 1) {
        lastX = e.clientX
        lastY = e.clientY
      } else if (pointers.size === 2) {
        const m = mid()
        if (!m || m.dist === 0) return
        startDist = m.dist
        startMid = { x: m.x, y: m.y }
        startPan = { x: panRef.current.x, y: panRef.current.y }
        startZoom = zoomRef.current
      }
      e.preventDefault()
    }
    const onMove = (e: PointerEvent): void => {
      if (!pointers.has(e.pointerId)) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

      if (pointers.size === 1) {
        const dx = e.clientX - lastX
        const dy = e.clientY - lastY
        lastX = e.clientX
        lastY = e.clientY
        panRef.current = {
          x: panRef.current.x + dx,
          y: panRef.current.y + dy,
        }
      } else if (pointers.size === 2 && startMid) {
        const m = mid()
        if (!m || m.dist === 0) return
        const factor = m.dist / startDist
        const rawZoom = startZoom * factor
        const newZoom = clampZoom(rawZoom, MIN_ZOOM, MAX_ZOOM)
        const effective = newZoom / startZoom
        const result = zoomAroundPoint(
          { pan: startPan, zoom: startZoom },
          startMid,
          effective,
          cachedRect,
        )
        panRef.current = result.pan
        zoomRef.current = result.zoom
      }
    }
    const onUp = (e: PointerEvent): void => {
      pointers.delete(e.pointerId)
      if (pointers.size === 1) {
        // pinch ended; re-anchor the drag with the remaining pointer
        const p = [...pointers.values()][0]!
        lastX = p.x
        lastY = p.y
        startMid = null
      } else if (pointers.size === 0) {
        startMid = null
      }
      try { canvas.releasePointerCapture(e.pointerId) } catch { /* jsdom */ }
    }

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)

    const onDblClick = (): void => {
      panRef.current = { x: 0, y: 0 }
      zoomRef.current = 1
    }

    const onWheel = (e: WheelEvent): void => {
      try { e.preventDefault() } catch { /* jsdom: passive listener */ }
      const factor = Math.exp(-e.deltaY * 0.01)
      const newZoom = clampZoom(zoomRef.current * factor, MIN_ZOOM, MAX_ZOOM)
      const effective = newZoom / zoomRef.current
      const result = zoomAroundPoint(
        { pan: { x: panRef.current.x, y: panRef.current.y }, zoom: zoomRef.current },
        { x: e.clientX, y: e.clientY },
        effective,
        cachedRect,
      )
      panRef.current = result.pan
      zoomRef.current = result.zoom
    }

    canvas.addEventListener('dblclick', onDblClick)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('dblclick', onDblClick)
      canvas.removeEventListener('wheel', onWheel)
    }
  }, [opts.enabled])

  return useMemo(
    () => ({ canvasRef, panRef, zoomRef, setZoom, recenter, resetPan }),
    [canvasRef, panRef, zoomRef, setZoom, recenter, resetPan],
  )
}
