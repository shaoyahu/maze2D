import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { createRng, pick, randInt, shuffle } from './rng'

describe('createRng (mulberry32)', () => {
  it('返回值始终在 [0, 1)', () => {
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

  it('同一颗种子是确定的', () => {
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

  it('不同种子产出不同的随机序列', () => {
    // 两个特定种子，已知在第一次取值时结果不同
    const a = createRng(1)()
    const b = createRng(2)()
    expect(a).not.toBe(b)
  })
})

describe('randInt', () => {
  it('返回 [0, max) 区间内的整数', () => {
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

  it('当 max 非正时抛出', () => {
    const rng = createRng(0)
    expect(() => randInt(rng, 0)).toThrow(RangeError)
    expect(() => randInt(rng, -1)).toThrow(RangeError)
  })
})

describe('shuffle', () => {
  it('保留所有元素（多重集相等）', () => {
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

  it('不会修改入参数组', () => {
    const arr = [1, 2, 3, 4, 5]
    const before = arr.slice()
    shuffle(createRng(42), arr)
    expect(arr).toEqual(before)
  })
})

describe('pick', () => {
  it('返回入参中的某个元素', () => {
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

  it('入参为空时抛出', () => {
    expect(() => pick(createRng(0), [])).toThrow(RangeError)
  })
})
