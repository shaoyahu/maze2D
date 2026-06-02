import { describe, expect, it } from 'vitest'
import { generatePrim } from './prim'
import { createRng } from '../rng'
import { Wall } from '../types'
import { mazeProperties } from '../__tests__/maze-properties'

describe("generatePrim — basic shape", () => {
  it('reports correct dimensions, seed, and algorithm tag', () => {
    const maze = generatePrim(6, 4, 7, createRng(7))
    expect(maze.width).toBe(6)
    expect(maze.height).toBe(4)
    expect(maze.seed).toBe(7)
    expect(maze.algorithm).toBe('prim')
    expect(maze.cellWalls).toHaveLength(24)
  })

  it('places start at (0,0) and goal at (w-1, h-1)', () => {
    const maze = generatePrim(5, 5, 1, createRng(1))
    expect(maze.start).toEqual({ x: 0, y: 0 })
    expect(maze.goal).toEqual({ x: 4, y: 4 })
  })

  it('throws on non-positive dimensions', () => {
    expect(() => generatePrim(0, 5, 0, createRng(0))).toThrow(RangeError)
    expect(() => generatePrim(5, 0, 0, createRng(0))).toThrow(RangeError)
    expect(() => generatePrim(-1, 5, 0, createRng(0))).toThrow(RangeError)
  })

  it('a 1x1 maze is one walled cell', () => {
    const maze = generatePrim(1, 1, 0, createRng(0))
    expect(maze.cellWalls[0]).toBe(Wall.All)
  })
})

describe("generatePrim — perfect-maze properties", () => {
  mazeProperties('prim', generatePrim)
})
