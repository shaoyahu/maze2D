import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { prefersReducedMotion } from './a11y'

describe('prefersReducedMotion', () => {
  const originalMatchMedia = window.matchMedia

  beforeEach(() => {
    // jsdom 不实现 matchMedia；我们为每个测试装一个桩。默认是
    // "无偏好"，跟大多数浏览器首次加载时一致。
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
  })

  afterEach(() => {
    window.matchMedia = originalMatchMedia
  })

  it('matchMedia 报告 reduce 媒体查询匹配时返回 true', () => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true,
      media: '',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })
    expect(prefersReducedMotion()).toBe(true)
  })

  it('matchMedia 报告无偏好时返回 false', () => {
    expect(prefersReducedMotion()).toBe(false)
  })

  it('matchMedia 不是函数时返回 false', () => {
    ;(window as unknown as { matchMedia: unknown }).matchMedia = undefined
    expect(prefersReducedMotion()).toBe(false)
  })
})
