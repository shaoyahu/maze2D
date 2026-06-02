import { describe, expect, it } from 'vitest'
import { ALGO_LABELS, GENERATORS } from './registry'
import { createRng } from './rng'

describe('registry', () => {
  it('exposes one generator per AlgoId', () => {
    expect(Object.keys(GENERATORS).sort()).toEqual(['dfs', 'kruskal', 'prim', 'wilson'])
  })

  it('every generator is callable and returns a maze with matching algorithm tag', () => {
    for (const [id, gen] of Object.entries(GENERATORS)) {
      const maze = gen(5, 4, 1, createRng(1))
      expect(maze.algorithm).toBe(id)
      expect(maze.width).toBe(5)
      expect(maze.height).toBe(4)
    }
  })

  it('has a human-readable label for every algorithm', () => {
    for (const id of Object.keys(GENERATORS)) {
      expect(ALGO_LABELS[id as keyof typeof ALGO_LABELS]).toBeTruthy()
    }
  })
})
