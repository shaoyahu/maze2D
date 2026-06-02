// Phase 0 smoke test: ensure Vitest + jsdom are wired up.
// Real kernel tests arrive in Phase 1.
import { describe, it, expect } from 'vitest'

describe('smoke', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2)
  })
})
