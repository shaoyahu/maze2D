import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { prefersReducedMotion } from './a11y'

describe('prefersReducedMotion', () => {
  const originalMatchMedia = window.matchMedia

  beforeEach(() => {
    // jsdom doesn't implement matchMedia; we install a stub for
    // each test. The default is "no preference" to match what
    // most browsers do on first load.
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

  it('returns true when matchMedia reports the reduce query matches', () => {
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

  it('returns false when matchMedia reports no preference', () => {
    expect(prefersReducedMotion()).toBe(false)
  })

  it('returns false when matchMedia is not a function', () => {
    ;(window as unknown as { matchMedia: unknown }).matchMedia = undefined
    expect(prefersReducedMotion()).toBe(false)
  })
})
