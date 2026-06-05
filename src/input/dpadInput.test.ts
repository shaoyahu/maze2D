import { describe, expect, it } from 'vitest'
import { dpadDirection } from './dpadInput'

describe('dpadDirection', () => {
  it('空集合返回 null', () => {
    expect(dpadDirection(new Set())).toBe(null)
  })

  it('仅 N 按下 → N', () => {
    expect(dpadDirection(new Set(['N']))).toBe('N')
  })

  it('仅 E 按下 → E', () => {
    expect(dpadDirection(new Set(['E']))).toBe('E')
  })

  it('仅 S 按下 → S', () => {
    expect(dpadDirection(new Set(['S']))).toBe('S')
  })

  it('仅 W 按下 → W', () => {
    expect(dpadDirection(new Set(['W']))).toBe('W')
  })

  it('N + E 同按 → N（优先级最高）', () => {
    expect(dpadDirection(new Set(['N', 'E']))).toBe('N')
  })

  it('E + S 同按 → E', () => {
    expect(dpadDirection(new Set(['E', 'S']))).toBe('E')
  })

  it('S + W 同按 → S', () => {
    expect(dpadDirection(new Set(['S', 'W']))).toBe('S')
  })

  it('W + N 同按 → N', () => {
    expect(dpadDirection(new Set(['W', 'N']))).toBe('N')
  })

  it('四个方向全按 → N', () => {
    expect(dpadDirection(new Set(['N', 'E', 'S', 'W']))).toBe('N')
  })
})
