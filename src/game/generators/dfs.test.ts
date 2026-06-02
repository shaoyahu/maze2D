import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { generateDfs } from './dfs'
import { createRng } from '../rng'
import { bfsReachable } from '../pathfinding'
import { hasWall, idx } from '../grid'
import { Wall } from '../types'

describe('generateDfs — basic shape', () => {
  it('reports the correct dimensions and seed', () => {
    const maze = generateDfs(7, 5, 123, createRng(123))
    expect(maze.width).toBe(7)
    expect(maze.height).toBe(5)
    expect(maze.seed).toBe(123)
    expect(maze.algorithm).toBe('dfs')
    expect(maze.cellWalls).toHaveLength(35)
  })

  it('places start at (0,0) and goal at (w-1, h-1)', () => {
    const maze = generateDfs(4, 3, 1, createRng(1))
    expect(maze.start).toEqual({ x: 0, y: 0 })
    expect(maze.goal).toEqual({ x: 3, y: 2 })
  })

  it('throws on non-positive dimensions', () => {
    expect(() => generateDfs(0, 5, 0, createRng(0))).toThrow(RangeError)
    expect(() => generateDfs(5, 0, 0, createRng(0))).toThrow(RangeError)
    expect(() => generateDfs(-1, 5, 0, createRng(0))).toThrow(RangeError)
  })

  it('a 1x1 maze is just one cell with all walls up', () => {
    const maze = generateDfs(1, 1, 0, createRng(0))
    expect(maze.cellWalls[0]).toBe(Wall.All)
  })
})

describe('generateDfs — perfect-maze properties (property tests)', () => {
  // The shape of the data we drive the property with.
  const arbDims = fc.record({
    w: fc.integer({ min: 1, max: 20 }),
    h: fc.integer({ min: 1, max: 20 }),
    seed: fc.integer({ min: 0, max: 0xffffffff }),
  })

  it('is deterministic: same (w, h, seed) → bit-identical cellWalls', () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const a = generateDfs(w, h, seed, createRng(seed))
        const b = generateDfs(w, h, seed, createRng(seed))
        expect(a.cellWalls).toEqual(b.cellWalls)
      }),
    )
  })

  it('every cell is reachable from the start', () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const maze = generateDfs(w, h, seed, createRng(seed))
        const reached = bfsReachable(maze)
        expect(reached.size).toBe(w * h)
      }),
    )
  })

  it('is a spanning tree: exactly V-1 passages (2*(V-1) clear wall bits)', () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const maze = generateDfs(w, h, seed, createRng(seed))
        const v = w * h
        let clearBits = 0
        for (let i = 0; i < maze.cellWalls.length; i++) {
          const wbits = maze.cellWalls[i] as number
          clearBits += (wbits & 1) === 0 ? 1 : 0
          clearBits += (wbits & 2) === 0 ? 1 : 0
          clearBits += (wbits & 4) === 0 ? 1 : 0
          clearBits += (wbits & 8) === 0 ? 1 : 0
        }
        expect(clearBits).toBe(2 * (v - 1))
      }),
    )
  })

  it('preserves the perimeter: every edge cell has its outward wall up', () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const maze = generateDfs(w, h, seed, createRng(seed))
        for (let x = 0; x < w; x++) {
          expect(hasWall(maze.cellWalls, w, { x, y: 0 }, 'N')).toBe(true)
          expect(hasWall(maze.cellWalls, w, { x, y: h - 1 }, 'S')).toBe(true)
        }
        for (let y = 0; y < h; y++) {
          expect(hasWall(maze.cellWalls, w, { x: 0, y }, 'W')).toBe(true)
          expect(hasWall(maze.cellWalls, w, { x: w - 1, y }, 'E')).toBe(true)
        }
      }),
    )
  })

  it('different seeds usually produce different mazes', () => {
    // We can't prove "always different" cheaply, but for a 10x10 maze
    // a single bit-flip is overwhelmingly likely. We sample a few
    // pairs and assert at least one of them differs.
    let anyDiffer = false
    for (let i = 0; i < 10 && !anyDiffer; i++) {
      const a = generateDfs(10, 10, i, createRng(i))
      const b = generateDfs(10, 10, i + 1, createRng(i + 1))
      if (a.cellWalls.length !== b.cellWalls.length) continue
      for (let k = 0; k < a.cellWalls.length; k++) {
        if (a.cellWalls[k] !== b.cellWalls[k]) {
          anyDiffer = true
          break
        }
      }
    }
    expect(anyDiffer).toBe(true)
  })
})

describe('generateDfs — wall symmetry (sanity)', () => {
  it('if A.carve[A→B] is open, B.carve[B→A] is also open', () => {
    const maze = generateDfs(6, 6, 99, createRng(99))
    for (let y = 0; y < maze.height; y++) {
      for (let x = 0; x < maze.width; x++) {
        const a = maze.cellWalls[idx(maze.width, x, y)] as number
        // East passage on A?
        if ((a & Wall.E) === 0) {
          // Then west passage on B (x+1, y) must also be open
          const b = maze.cellWalls[idx(maze.width, x + 1, y)] as number
          expect(b & Wall.W).toBe(0)
        }
        if ((a & Wall.S) === 0) {
          const b = maze.cellWalls[idx(maze.width, x, y + 1)] as number
          expect(b & Wall.N).toBe(0)
        }
      }
    }
  })
})
