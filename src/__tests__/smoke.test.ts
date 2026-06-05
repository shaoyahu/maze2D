// Phase 0 的冒烟测试：确认 Vitest + jsdom 已正确接通。
// 真正的内核测试在 Phase 1 加入。
import { describe, it, expect } from 'vitest'

describe('smoke', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2)
  })
})
