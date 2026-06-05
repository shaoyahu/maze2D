import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { tryVibrate } from './haptics'

describe('tryVibrate', () => {
  const originalVibrate = navigator.vibrate
  const originalMatchMedia = window.matchMedia

  beforeEach(() => {
    navigator.vibrate = vi.fn()
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      media: '',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })
  })

  afterEach(() => {
    navigator.vibrate = originalVibrate
    window.matchMedia = originalMatchMedia
  })

  it('以给定的持续时间调用 navigator.vibrate', () => {
    tryVibrate(8)
    expect(navigator.vibrate).toHaveBeenCalledWith(8)
  })

  it('持续时间为 0 或负数时不做事', () => {
    tryVibrate(0)
    tryVibrate(-5)
    expect(navigator.vibrate).not.toHaveBeenCalled()
  })

  it('设置了 prefers-reduced-motion 时不做', () => {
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
    tryVibrate(8)
    expect(navigator.vibrate).not.toHaveBeenCalled()
  })

  it('navigator.vibrate 不可用时不做', () => {
    ;(navigator as unknown as { vibrate: unknown }).vibrate = undefined
    expect(() => tryVibrate(8)).not.toThrow()
  })

  it('吞掉 vibrate 抛出的错误', () => {
    navigator.vibrate = vi.fn(() => {
      throw new Error('blocked')
    })
    expect(() => tryVibrate(8)).not.toThrow()
  })
})
