import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render } from '@testing-library/react'
import { useEffect } from 'react'
import { useViewportGestures, type ViewportGestures } from './useViewportGestures'

/**
 * 把 hook 挂到一个真实的 DOM 元素上,这样后续任务里的 pointer
 * 事件可以 dispatch 到 `canvasRef.current`。`Harness` 同时把 hook
 * 实例通过 `probeRef.current` 暴露给断言。
 */
function makeHarness(enabled: boolean): {
  host: HTMLDivElement
  getCanvas: () => HTMLCanvasElement | null
  getVp: () => ViewportGestures
} {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const probeRef: { current: ViewportGestures | null } = { current: null }
  function Harness(): null {
    const vp = useViewportGestures({ enabled })
    useEffect(() => {
      probeRef.current = vp
    })
    return null
  }
  render(<Harness />, { container: host })
  // 挂载后手动把 <canvas> 塞进 host,塞之前 vp.canvasRef.current 还没有
  // 节点,我们先在 probeRef 里改写 canvasRef 指向真实元素,绕过 hook 的
  // 内部 ref。简化的做法:让 host 元素就是 canvas 的 parent,在 Harness
  // 里创建并 append 一个 <canvas>。这里我们用更简单的方式:
  const canvas = document.createElement('canvas')
  host.appendChild(canvas)
  if (probeRef.current) {
    ;(probeRef.current.canvasRef as { current: HTMLCanvasElement | null }).current = canvas
  }
  return {
    host,
    getCanvas: () => canvas,
    getVp: () => probeRef.current as unknown as ViewportGestures,
  }
}

describe('useViewportGestures (skeleton)', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('starts with pan (0, 0) and zoom 1', () => {
    const { getVp } = makeHarness(true)
    const vp = getVp()
    expect(vp.panRef.current).toEqual({ x: 0, y: 0 })
    expect(vp.zoomRef.current).toBe(1)
  })

  it('setZoom clamps to [MIN_ZOOM, MAX_ZOOM]', () => {
    const { getVp } = makeVp(true)
    const vp = getVp()
    act(() => vp.setZoom(0.1))
    expect(vp.zoomRef.current).toBe(0.5)
    act(() => vp.setZoom(10))
    expect(vp.zoomRef.current).toBe(3)
    act(() => vp.setZoom(1.7))
    expect(vp.zoomRef.current).toBe(1.7)
  })

  it('recenter resets pan and zoom', () => {
    const { getVp } = makeVp(true)
    const vp = getVp()
    act(() => {
      vp.panRef.current = { x: 50, y: 50 }
      vp.zoomRef.current = 2
      vp.recenter()
    })
    expect(vp.panRef.current).toEqual({ x: 0, y: 0 })
    expect(vp.zoomRef.current).toBe(1)
  })

  it('resetPan only resets pan, leaves zoom alone', () => {
    const { getVp } = makeVp(true)
    const vp = getVp()
    act(() => {
      vp.panRef.current = { x: 50, y: 50 }
      vp.zoomRef.current = 2
      vp.resetPan()
    })
    expect(vp.panRef.current).toEqual({ x: 0, y: 0 })
    expect(vp.zoomRef.current).toBe(2)
  })

  it('enabled: false → setZoom/recenter/resetPan are no-ops, refs stay (0,0)/1', () => {
    const { getVp } = makeVp(false)
    const vp = getVp()
    act(() => {
      vp.setZoom(2)
      vp.recenter()
      vp.resetPan()
    })
    expect(vp.panRef.current).toEqual({ x: 0, y: 0 })
    expect(vp.zoomRef.current).toBe(1)
  })
})

// re-export the helper for the test signature expected above
function makeVp(enabled: boolean) {
  return makeHarness(enabled)
}
