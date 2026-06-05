import { describe, expect, it } from 'vitest'
import { ALGO_LABELS, GENERATORS } from './registry'
import { createRng } from './rng'

describe('registry', () => {
  it('为每个 AlgoId 都暴露一个生成器', () => {
    expect(Object.keys(GENERATORS).sort()).toEqual(['dfs', 'kruskal', 'prim', 'wilson'])
  })

  it('每个生成器都可调用，且返回迷宫带匹配的算法标签', () => {
    for (const [id, gen] of Object.entries(GENERATORS)) {
      const maze = gen(5, 4, 1, createRng(1))
      expect(maze.algorithm).toBe(id)
      expect(maze.width).toBe(5)
      expect(maze.height).toBe(4)
    }
  })

  it('为每个算法都提供了人可读的标签', () => {
    for (const id of Object.keys(GENERATORS)) {
      expect(ALGO_LABELS[id as keyof typeof ALGO_LABELS]).toBeTruthy()
    }
  })
})
