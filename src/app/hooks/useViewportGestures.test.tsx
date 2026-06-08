import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render } from '@testing-library/react'
import { useEffect, useState, type ReactElement } from 'react'
import { useViewportGestures, type ViewportGestures } from './useViewportGestures'
import { useGameStore } from '../store/gameStore'
import { spawnPlayer } from '@game/movement'
import { parseHandLayout } from '@game/levels'

// Setup: small maze + player at (1,1) so any future task that reaches into
// the store (clampPan, etc.) has real (mazeWorld, playerWorld) to work with.
useGameStore.setState({
  maze: parseHandLayout(['#######', '#S    #', '#     #', '#    G#', '#######']),
  player: spawnPlayer({ x: 1, y: 1 }),
  status: 'playing',
  moves: 0,
  startedAt: 0,
})

/**
 * 把 hook 挂到一个真实的 DOM 元素上,这样后续任务里的 pointer
 * 事件可以 dispatch 到 `canvasRef.current`。`Harness` 同时把 hook
 * 实例通过 `probeRef.current` 暴露给断言。
 *
 * `Harness` 渲染一个真正的 `<canvas>` 元素 —— 这样 hook 的
 * `useEffect` 第一次跑时 `canvasRef.current` 就已经指向了 DOM 节点,
 * 事件监听器能正确挂上;事件 dispatch 测试 (Task 6+) 才能工作。
 */
function makeHarness(enabled: boolean): {
  host: HTMLDivElement
  getCanvas: () => HTMLCanvasElement | null
  getVp: () => ViewportGestures
} {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const probeRef: { current: ViewportGestures | null } = { current: null }
  const canvasHolder: { current: HTMLCanvasElement | null } = { current: null }
  function Harness(): ReactElement {
    const vp = useViewportGestures({ enabled })
    useEffect(() => {
      probeRef.current = vp
    })
    return (
      <canvas
        ref={(el) => {
          canvasHolder.current = el
          // 直接通过闭包写 hook 内部 ref。React 的 ref callback 在
          // commit phase 同步跑,先于 useEffect;此时 `vp` 已经在
          // render 阶段创建好,canvasRef 立即拿到 DOM 节点。
          vp.canvasRef.current = el
        }}
      />
    )
  }
  render(<Harness />, { container: host })
  return {
    host,
    getCanvas: () => canvasHolder.current,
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

  it('drag: pointerdown → move → move updates panRef via clampPan', () => {
    const { getCanvas, getVp } = makeHarness(true)
    const canvas = getCanvas()!
    const vp = getVp()

    // The drag handler writes raw pan (no clamp). MazeCanvas.redraw is
    // responsible for clampPan on read; the hook just accumulates deltas.
    const dispatch = (type: string, x: number, y: number) => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true })
      Object.defineProperty(e, 'clientX', { value: x, configurable: true })
      Object.defineProperty(e, 'clientY', { value: y, configurable: true })
      Object.defineProperty(e, 'pointerId', { value: 1, configurable: true })
      act(() => { canvas.dispatchEvent(e) })
    }

    dispatch('pointerdown', 100, 100)
    dispatch('pointermove', 150, 130) // delta (50, 30)
    dispatch('pointermove', 200, 180) // delta (50, 50)

    // pan moved from (0,0): the raw delta accumulates.
    expect(vp.panRef.current.x).not.toBe(0)
    expect(vp.panRef.current.y).not.toBe(0)

    dispatch('pointerup', 200, 180)
    // After up, no more drag; further moves should not change pan.
    const snap = { ...vp.panRef.current }
    dispatch('pointermove', 999, 999)
    expect(vp.panRef.current).toEqual(snap)
  })

  it('pinch: 2 pointers → move changes both panRef and zoomRef', () => {
    const { getCanvas, getVp } = makeHarness(true)
    const canvas = getCanvas()!
    const vp = getVp()

    const dispatch = (type: string, id: number, x: number, y: number) => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true })
      Object.defineProperty(e, 'clientX', { value: x, configurable: true })
      Object.defineProperty(e, 'clientY', { value: y, configurable: true })
      Object.defineProperty(e, 'pointerId', { value: id, configurable: true })
      act(() => { canvas.dispatchEvent(e) })
    }

    // Two fingers down, 100px apart, midpoint at (200, 200).
    dispatch('pointerdown', 1, 150, 200)
    dispatch('pointerdown', 2, 250, 200)

    // Spread the fingers: 100 → 200px distance, midpoint unchanged.
    dispatch('pointermove', 1, 100, 200)
    dispatch('pointermove', 2, 300, 200)

    // factor = 200/100 = 2 → newZoom = 1 * 2 = 2 (in [0.5, 3], no clamp).
    // jsdom's getBoundingClientRect() returns 0×0, so the fallback canvas
    // size is { width: 1, height: 1 }. With anchor=(200,200), startPan=(0,0),
    // zoomAroundPoint gives newPan = 0 + (200 - 0.5 - 0) * (1 - 2) = -199.5.
    // All math is deterministic, so we assert the exact values — this catches
    // regressions where the right zoom factor is computed but the pan re-anchor
    // is skipped (or zoomAroundPoint is called with wrong arguments).
    expect(vp.zoomRef.current).toBe(2)
    expect(vp.panRef.current.x).toBeCloseTo(-199.5, 5)
    expect(vp.panRef.current.y).toBeCloseTo(-199.5, 5)
  })

  it('pinch: 2→1 pointers → remaining finger drags from its current position', () => {
    const { getCanvas, getVp } = makeHarness(true)
    const canvas = getCanvas()!
    const vp = getVp()

    const dispatch = (type: string, id: number, x: number, y: number) => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true })
      Object.defineProperty(e, 'clientX', { value: x, configurable: true })
      Object.defineProperty(e, 'clientY', { value: y, configurable: true })
      Object.defineProperty(e, 'pointerId', { value: id, configurable: true })
      act(() => { canvas.dispatchEvent(e) })
    }

    // Pinch: two fingers down, then lift one. The remaining finger should
    // become a drag anchor — a subsequent pointermove must NOT be treated as
    // a delta from the (stale) drag's `lastX/Y` left over from before pinch.
    dispatch('pointerdown', 1, 150, 200)
    dispatch('pointerdown', 2, 250, 200)
    dispatch('pointermove', 1, 100, 200) // spread
    dispatch('pointermove', 2, 300, 200) // spread

    const panAfterPinch = { ...vp.panRef.current }

    // Lift finger 2 — finger 1 is currently at (100, 200).
    dispatch('pointerup', 2, 300, 200)

    // Now drag finger 1 from (100, 200) → (110, 210). The delta is (+10, +10).
    dispatch('pointermove', 1, 110, 210)
    expect(vp.panRef.current.x).toBeCloseTo(panAfterPinch.x + 10, 5)
    expect(vp.panRef.current.y).toBeCloseTo(panAfterPinch.y + 10, 5)
  })

  it('pinch: dist=0 (two fingers exactly on top of each other) is a no-op', () => {
    const { getCanvas, getVp } = makeHarness(true)
    const canvas = getCanvas()!
    const vp = getVp()

    const dispatch = (type: string, id: number, x: number, y: number) => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true })
      Object.defineProperty(e, 'clientX', { value: x, configurable: true })
      Object.defineProperty(e, 'clientY', { value: y, configurable: true })
      Object.defineProperty(e, 'pointerId', { value: id, configurable: true })
      act(() => { canvas.dispatchEvent(e) })
    }

    // Both pointers down at the exact same coordinate — dist = 0.
    // The hook must guard against the divide-by-zero (`factor = m.dist / startDist`)
    // and leave pan/zoom untouched.
    dispatch('pointerdown', 1, 200, 200)
    dispatch('pointerdown', 2, 200, 200)
    dispatch('pointermove', 1, 200, 200)
    dispatch('pointermove', 2, 200, 200)

    expect(vp.panRef.current).toEqual({ x: 0, y: 0 })
    expect(vp.zoomRef.current).toBe(1)
  })

  it('dblclick on canvas calls recenter (pan=0, zoom=1)', () => {
    const { getCanvas, getVp } = makeHarness(true)
    const canvas = getCanvas()!
    const vp = getVp()

    act(() => {
      vp.panRef.current = { x: 50, y: 60 }
      vp.zoomRef.current = 1.7
    })

    const e = new MouseEvent('dblclick', { bubbles: true, cancelable: true })
    act(() => { canvas.dispatchEvent(e) })

    expect(vp.panRef.current).toEqual({ x: 0, y: 0 })
    expect(vp.zoomRef.current).toBe(1)
  })

  it('wheel on canvas changes zoom and adjusts pan via zoomAroundPoint', () => {
    const { getCanvas, getVp } = makeHarness(true)
    const canvas = getCanvas()!
    const vp = getVp()
    // Mock getBoundingClientRect so the hook has a canvas size.
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 400, bottom: 800,
      width: 400, height: 800, toJSON: () => ({}),
    } as DOMRect)

    const dispatch = (deltaY: number, x: number, y: number) => {
      const e = new WheelEvent('wheel', {
        bubbles: true, cancelable: true, deltaY, clientX: x, clientY: y,
      })
      act(() => { canvas.dispatchEvent(e) })
    }

    dispatch(-100, 200, 400) // zoom in
    expect(vp.zoomRef.current).toBeGreaterThan(1)

    dispatch(+200, 200, 400) // zoom out
    // 2x delta → still clamped to >= 0.5
    expect(vp.zoomRef.current).toBeLessThanOrEqual(3)
    expect(vp.zoomRef.current).toBeGreaterThanOrEqual(0.5)
  })

  it('enabled: false → no dblclick or wheel listeners fire (refs unchanged)', () => {
    const { getCanvas, getVp } = makeHarness(false)
    const canvas = getCanvas()!
    const vp = getVp()
    act(() => {
      canvas.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      canvas.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -100 }))
    })
    expect(vp.panRef.current).toEqual({ x: 0, y: 0 })
    expect(vp.zoomRef.current).toBe(1)
  })
})

// re-export the helper for the test signature expected above
function makeVp(enabled: boolean) {
  return makeHarness(enabled)
}

describe('useViewportGestures: 返回引用在 re-render 之间保持稳定', () => {
  // 回归锁死:bug 修复前,`useViewportGestures` 的 return { ... } 是
  // 新对象字面量,App 任何 store 变化(如 moves + 1)触发 re-render
  // 都会让返回值引用变化,导致 App.tsx:94-96 的 effect
  // `[maze, viewport]` 误判依赖变化,反复调用 recenter() 把
  // zoomRef.current 重置成 1。
  beforeEach(() => {
    document.body.innerHTML = ''
  })
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('同一个组件多次 re-render,hook 返回的对象引用保持不变', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)

    const recorded: ViewportGestures[] = []
    let bump: (() => void) | null = null

    function Harness(): ReactElement {
      const [tick, setTick] = useState(0)
      void tick
      bump = () => setTick((t) => t + 1)
      const vp = useViewportGestures({ enabled: true })
      recorded.push(vp)
      return <canvas ref={(el) => { if (el) vp.canvasRef.current = el }} />
    }
    render(<Harness />, { container: host })

    expect(recorded.length).toBe(1)
    const first = recorded[0]

    // 触发 3 次 re-render(模拟外部 store 变化传导)。
    act(() => { bump!() })
    act(() => { bump!() })
    act(() => { bump!() })

    expect(recorded.length).toBe(4)
    for (let i = 1; i < recorded.length; i++) {
      expect(recorded[i]).toBe(first)
    }
  })

  it('recenter / resetPan / setZoom 三个回调引用也在 re-render 之间稳定', () => {
    // 这条独立于上一条:即便对象引用稳定(用 useMemo 修好后),
    // 内部回调也应保持稳定 —— useCallback 已经做到这一点,
    // 此处锁死防止未来重构退化成"每次都 new 一个回调"。
    const host = document.createElement('div')
    document.body.appendChild(host)

    let bump: (() => void) | null = null
    const callbacks: Array<Pick<ViewportGestures, 'recenter' | 'resetPan' | 'setZoom'>> = []

    function Harness(): ReactElement {
      const [tick, setTick] = useState(0)
      void tick
      bump = () => setTick((t) => t + 1)
      const vp = useViewportGestures({ enabled: true })
      callbacks.push({ recenter: vp.recenter, resetPan: vp.resetPan, setZoom: vp.setZoom })
      return <canvas ref={(el) => { if (el) vp.canvasRef.current = el }} />
    }
    render(<Harness />, { container: host })

    const first = callbacks[0]!

    act(() => { bump!() })
    act(() => { bump!() })

    expect(callbacks.length).toBe(3)
    for (const c of callbacks) {
      expect(c.recenter).toBe(first.recenter)
      expect(c.resetPan).toBe(first.resetPan)
      expect(c.setZoom).toBe(first.setZoom)
    }
  })
})
