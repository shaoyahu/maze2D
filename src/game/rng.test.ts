import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { createRng, pick, randInt, shuffle } from './rng'

describe('createRng (mulberry32)', () => {
  it('always returns numbers in [0, 1)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
        const rng = createRng(seed)
        for (let i = 0; i < 200; i++) {
          const v = rng()
          expect(v).toBeGreaterThanOrEqual(0)
          expect(v).toBeLessThan(1)
          expect(Number.isFinite(v)).toBe(true)
        }
      }),
    )
  })

  it('is deterministic for the same seed', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
        const a = createRng(seed)
        const b = createRng(seed)
        for (let i = 0; i < 50; i++) {
          expect(a()).toBe(b())
        }
      }),
    )
  })

  it('produces different streams for different seeds', () => {
    // two specific seeds known to disagree in the first draw
    const a = createRng(1)()
    const b = createRng(2)()
    expect(a).not.toBe(b)
  })
})

describe('randInt', () => {
  it('returns an integer in [0, max)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 1, max: 1000 }),
        (seed, max) => {
          const rng = createRng(seed)
          for (let i = 0; i < 100; i++) {
            const v = randInt(rng, max)
            expect(Number.isInteger(v)).toBe(true)
            expect(v).toBeGreaterThanOrEqual(0)
            expect(v).toBeLessThan(max)
          }
        },
      ),
    )
  })

  it('throws on non-positive max', () => {
    const rng = createRng(0)
    expect(() => randInt(rng, 0)).toThrow(RangeError)
    expect(() => randInt(rng, -1)).toThrow(RangeError)
  })
})

describe('shuffle', () => {
  it('preserves all elements (multiset equality)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.uniqueArray(fc.integer(), { minLength: 0, maxLength: 50 }),
        (seed, arr) => {
          const rng = createRng(seed)
          const out = shuffle(rng, arr)
          expect(out.slice().sort((a, b) => a - b)).toEqual(
            arr.slice().sort((a, b) => a - b),
          )
          expect(out).toHaveLength(arr.length)
        },
      ),
    )
  })

  it('does not mutate the input', () => {
    const arr = [1, 2, 3, 4, 5]
    const before = arr.slice()
    shuffle(createRng(42), arr)
    expect(arr).toEqual(before)
  })
})

describe('pick', () => {
  it('returns an element of the input', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.uniqueArray(fc.string(), { minLength: 1, maxLength: 30 }),
        (seed, arr) => {
          const rng = createRng(seed)
          const v = pick(rng, arr)
          expect(arr).toContain(v)
        },
      ),
    )
  })

  it('throws on empty input', () => {
    expect(() => pick(createRng(0), [])).toThrow(RangeError)
  })
})
