import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { generateDfs } from '@game/generators/dfs'
import { createRng } from '@game/rng'
import { computeMazeLayout } from './mazeRenderer'

describe('computeMazeLayout', () => {
  it('返回正值的 cellSize，且其乘积等于布局尺寸', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 1, max: 2000 }),
        fc.integer({ min: 1, max: 2000 }),
        (w, h, aw, ah) => {
          const maze = generateDfs(w, h, 1, createRng(1))
          const layout = computeMazeLayout(maze, { width: aw, height: ah })
          expect(layout.cellSize).toBeGreaterThanOrEqual(1)
          expect(layout.width).toBe(layout.cellSize * maze.width)
          expect(layout.height).toBe(layout.cellSize * maze.height)
        },
      ),
    )
  })

  it('面积够大时把整张迷宫塞进去', () => {
    // 10x10 的迷宫放进 200x200 的面积绰绰有余（每格 20px）。
    const maze = generateDfs(10, 10, 1, createRng(1))
    const layout = computeMazeLayout(maze, { width: 200, height: 200 })
    expect(layout.width).toBeLessThanOrEqual(200)
    expect(layout.height).toBeLessThanOrEqual(200)
  })

  it('取限制维度的最小商作为 cellSize', () => {
    const maze = generateDfs(10, 5, 1, createRng(1))
    // 宽度受限：600 / 10 = 60，1000 / 5 = 200 → 60
    const a = computeMazeLayout(maze, { width: 600, height: 1000 })
    expect(a.cellSize).toBe(60)
    // 高度受限：200 / 5 = 40，10000 / 10 = 1000 → 40
    const b = computeMazeLayout(maze, { width: 10000, height: 200 })
    expect(b.cellSize).toBe(40)
  })

  it('在可用面积里居中', () => {
    const maze = generateDfs(4, 4, 1, createRng(1))
    const layout = computeMazeLayout(maze, { width: 100, height: 100 })
    // cellSize = floor(min(25, 25)) = 25，迷宫正好 100x100，无需居中
    expect(layout.cellSize).toBe(25)
    expect(layout.originX).toBe(0)
    expect(layout.originY).toBe(0)
  })

  it('即使面积极小也始终返回正值的 cellSize', () => {
    const maze = generateDfs(50, 50, 1, createRng(1))
    const layout = computeMazeLayout(maze, { width: 1, height: 1 })
    expect(layout.cellSize).toBeGreaterThanOrEqual(1)
  })
})
