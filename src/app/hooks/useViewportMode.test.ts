/**
 * useViewportMode 的契约测试。
 *
 * 跟 Joystick.css 共用同一个 breakpoint (max-width: 768px ↔ min-width: 769px),
 * CSS 和 JS 共享一个真理来源。这里只测 JS 这边的状态机;
 * 媒体查询的 breakpoint 字面量在两个文件里重复,任何一边改了
 * 另一边都得跟着改 —— 用 @see 注释指过去。
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useViewportMode } from './useViewportMode'

interface MockMql {
  matches: boolean
  media: string
  onchange: null
  addEventListener: ReturnType<typeof vi.fn>
  removeEventListener: ReturnType<typeof vi.fn>
  addListener: ReturnType<typeof vi.fn>
  removeListener: ReturnType<typeof vi.fn>
  dispatchEvent: ReturnType<typeof vi.fn>
}

function makeMatchMedia(initial: boolean): {
  mql: MockMql
  trigger: (matches: boolean) => void
} {
  const listeners = new Set<(e: Event) => void>()
  const mql: MockMql = {
    matches: initial,
    media: '(max-width: 768px)',
    onchange: null,
    addEventListener: vi.fn((_type: string, cb: (e: Event) => void) => {
      listeners.add(cb)
    }),
    removeEventListener: vi.fn((_type: string, cb: (e: Event) => void) => {
      listeners.delete(cb)
    }),
    addListener: vi.fn((cb: (e: Event) => void) => {
      listeners.add(cb)
    }),
    removeListener: vi.fn((cb: (e: Event) => void) => {
      listeners.delete(cb)
    }),
    dispatchEvent: vi.fn(() => true),
  }
  return {
    mql,
    trigger: (matches) => {
      mql.matches = matches
      listeners.forEach((cb) => cb(new Event('change')))
    },
  }
}

describe('useViewportMode', () => {
  const originalMatchMedia = window.matchMedia

  afterEach(() => {
    window.matchMedia = originalMatchMedia
  })

  it('returns "desktop" when viewport is wider than the mobile breakpoint', () => {
    const { mql } = makeMatchMedia(false)
    window.matchMedia = vi.fn().mockReturnValue(mql)
    const { result } = renderHook(() => useViewportMode())
    expect(result.current).toBe('desktop')
  })

  it('returns "mobile" when viewport is at most the mobile breakpoint', () => {
    const { mql } = makeMatchMedia(true)
    window.matchMedia = vi.fn().mockReturnValue(mql)
    const { result } = renderHook(() => useViewportMode())
    expect(result.current).toBe('mobile')
  })

  it('updates when matchMedia fires a change event', () => {
    const { mql, trigger } = makeMatchMedia(true)
    window.matchMedia = vi.fn().mockReturnValue(mql)
    const { result } = renderHook(() => useViewportMode())
    expect(result.current).toBe('mobile')

    act(() => {
      trigger(false)
    })
    expect(result.current).toBe('desktop')

    act(() => {
      trigger(true)
    })
    expect(result.current).toBe('mobile')
  })

  it('removes the change listener on unmount', () => {
    const { mql } = makeMatchMedia(true)
    window.matchMedia = vi.fn().mockReturnValue(mql)
    const { unmount } = renderHook(() => useViewportMode())
    unmount()
    expect(mql.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function))
  })
})
