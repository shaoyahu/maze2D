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

  it('calls navigator.vibrate with the requested duration', () => {
    tryVibrate(8)
    expect(navigator.vibrate).toHaveBeenCalledWith(8)
  })

  it('is a no-op for zero or negative durations', () => {
    tryVibrate(0)
    tryVibrate(-5)
    expect(navigator.vibrate).not.toHaveBeenCalled()
  })

  it('is a no-op when prefers-reduced-motion is set', () => {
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

  it('is a no-op when navigator.vibrate is unavailable', () => {
    ;(navigator as unknown as { vibrate: unknown }).vibrate = undefined
    expect(() => tryVibrate(8)).not.toThrow()
  })

  it('swallows errors thrown by vibrate', () => {
    navigator.vibrate = vi.fn(() => {
      throw new Error('blocked')
    })
    expect(() => tryVibrate(8)).not.toThrow()
  })
})
