import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { generateDfs } from '../game/generators/dfs'
import { createRng } from '../game/rng'
import { computeMazeLayout } from './mazeRenderer'

describe('computeMazeLayout', () => {
  it('returns a positive cell size whose product equals the layout', () => {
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

  it('fits the maze in the area when the area is large enough', () => {
    // For a 10x10 maze, a 200x200 area is more than enough (20px cells).
    const maze = generateDfs(10, 10, 1, createRng(1))
    const layout = computeMazeLayout(maze, { width: 200, height: 200 })
    expect(layout.width).toBeLessThanOrEqual(200)
    expect(layout.height).toBeLessThanOrEqual(200)
  })

  it('uses the limiting dimension to pick the cell size', () => {
    const maze = generateDfs(10, 5, 1, createRng(1))
    // width-limited: 600 / 10 = 60, 1000 / 5 = 200 → 60
    const a = computeMazeLayout(maze, { width: 600, height: 1000 })
    expect(a.cellSize).toBe(60)
    // height-limited: 200 / 5 = 40, 10000 / 10 = 1000 → 40
    const b = computeMazeLayout(maze, { width: 10000, height: 200 })
    expect(b.cellSize).toBe(40)
  })

  it('centers the maze in the available area', () => {
    const maze = generateDfs(4, 4, 1, createRng(1))
    const layout = computeMazeLayout(maze, { width: 100, height: 100 })
    // cellSize = floor(min(25, 25)) = 25, maze is 100x100, no centering needed
    expect(layout.cellSize).toBe(25)
    expect(layout.originX).toBe(0)
    expect(layout.originY).toBe(0)
  })

  it('always returns a positive cell size, even for tiny areas', () => {
    const maze = generateDfs(50, 50, 1, createRng(1))
    const layout = computeMazeLayout(maze, { width: 1, height: 1 })
    expect(layout.cellSize).toBeGreaterThanOrEqual(1)
  })
})
