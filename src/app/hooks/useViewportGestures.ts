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
import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { MIN_ZOOM, MAX_ZOOM, clampZoom } from '../../render/viewport'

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

  // Single-pointer drag: pointerdown → pointermove updates `panRef.current`
  // by accumulating raw (clientX, clientY) deltas. Clamping is delegated
  // to the redraw path (`MazeCanvas.redraw` calls `clampPan` on read),
  // so this handler stays free of store / layout / canvas-size knowledge.
  useEffect(() => {
    if (!opts.enabled) return
    const canvas = canvasRef.current
    if (!canvas) return

    let activePointer: number | null = null
    let lastX = 0
    let lastY = 0
    const onDown = (e: PointerEvent): void => {
      if (activePointer !== null) return
      activePointer = e.pointerId
      lastX = e.clientX
      lastY = e.clientY
      try { canvas.setPointerCapture(e.pointerId) } catch { /* jsdom: not implemented */ }
      e.preventDefault()
    }
    const onMove = (e: PointerEvent): void => {
      if (e.pointerId !== activePointer) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      panRef.current = {
        x: panRef.current.x + dx,
        y: panRef.current.y + dy,
      }
    }
    const onUp = (e: PointerEvent): void => {
      if (e.pointerId !== activePointer) return
      activePointer = null
      try { canvas.releasePointerCapture(e.pointerId) } catch { /* jsdom */ }
    }

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    return () => {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
    }
  }, [opts.enabled])

  return { canvasRef, panRef, zoomRef, setZoom, recenter, resetPan }
}
