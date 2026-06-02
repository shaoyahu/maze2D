import { describe, expect, it } from 'vitest'
import { generateWilson } from './wilson'
import { createRng } from '../rng'
import { Wall } from '../types'
import { mazeProperties } from '../__tests__/maze-properties'

describe("generateWilson — basic shape", () => {
  it('reports correct dimensions, seed, and algorithm tag', () => {
    const maze = generateWilson(6, 4, 7, createRng(7))
    expect(maze.width).toBe(6)
    expect(maze.height).toBe(4)
    expect(maze.seed).toBe(7)
    expect(maze.algorithm).toBe('wilson')
    expect(maze.cellWalls).toHaveLength(24)
  })

  it('places start at (0,0) and goal at (w-1, h-1)', () => {
    const maze = generateWilson(5, 5, 1, createRng(1))
    expect(maze.start).toEqual({ x: 0, y: 0 })
    expect(maze.goal).toEqual({ x: 4, y: 4 })
  })

  it('throws on non-positive dimensions', () => {
    expect(() => generateWilson(0, 5, 0, createRng(0))).toThrow(RangeError)
    expect(() => generateWilson(5, 0, 0, createRng(0))).toThrow(RangeError)
  })

  it('a 1x1 maze is one walled cell', () => {
    const maze = generateWilson(1, 1, 0, createRng(0))
    expect(maze.cellWalls[0]).toBe(Wall.All)
  })

  it('a 2x2 maze has exactly 3 carved passages (= V-1)', () => {
    const maze = generateWilson(2, 2, 1, createRng(1))
    let clear = 0
    for (let i = 0; i < maze.cellWalls.length; i++) {
      const w = maze.cellWalls[i] as number
      clear += (w & 1) === 0 ? 1 : 0
      clear += (w & 2) === 0 ? 1 : 0
      clear += (w & 4) === 0 ? 1 : 0
      clear += (w & 8) === 0 ? 1 : 0
    }
    expect(clear).toBe(6) // 2 * (4 - 1)
  })
})

describe("generateWilson — perfect-maze properties", () => {
  mazeProperties('wilson', generateWilson)
})

describe("generateWilson — runtime guard", () => {
  // Wilson's expected runtime is the slowest of the three (random walk).
  // We don't assert a hard number, but it should complete a 20x20
  // in well under a second on a laptop.
  it('completes a 20x20 maze in under 2s', () => {
    const start = performance.now()
    generateWilson(20, 20, 42, createRng(42))
    expect(performance.now() - start).toBeLessThan(2000)
  })
})
