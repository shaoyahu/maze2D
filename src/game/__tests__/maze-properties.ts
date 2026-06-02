/**
 * Shared property assertions for "is this a perfect maze?" Each
 * generator's test file calls `mazeProperties(algoId, gen)` to
 * register the standard battery:
 *
 *   - determinism (same seed → bit-identical walls)
 *   - reachability (BFS from start hits every cell)
 *   - spanning tree (exactly 2·(V-1) clear wall bits)
 *   - perimeter integrity (outer walls stay up)
 *   - wall symmetry (A→B open ⇔ B→A open)
 *
 * Keeping these in one place means a new generator only has to satisfy
 * one shared contract; if it doesn't, the failure points at the right
 * algorithm's test file.
 */
import fc from 'fast-check'
import { bfsReachable } from '../pathfinding'
import { hasWall } from '../grid'
import type { AlgoId, Maze } from '../types'
import type { Rng } from '../rng'
import { createRng } from '../rng'

export type GeneratorFn = (w: number, h: number, seed: number, rng: Rng) => Maze

export const arbDims = fc.record({
  w: fc.integer({ min: 1, max: 15 }),
  h: fc.integer({ min: 1, max: 15 }),
  seed: fc.integer({ min: 0, max: 0xffffffff }),
})

export function mazeProperties(algoId: AlgoId, gen: GeneratorFn): void {
  it(`${algoId}: is deterministic (same seed → bit-identical walls)`, () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const a = gen(w, h, seed, createRng(seed))
        const b = gen(w, h, seed, createRng(seed))
        expect(a.cellWalls).toEqual(b.cellWalls)
      }),
    )
  })

  it(`${algoId}: every cell is reachable from the start`, () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const maze = gen(w, h, seed, createRng(seed))
        expect(bfsReachable(maze).size).toBe(w * h)
      }),
    )
  })

  it(`${algoId}: is a spanning tree (2·(V-1) clear wall bits)`, () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const maze = gen(w, h, seed, createRng(seed))
        let clearBits = 0
        for (let i = 0; i < maze.cellWalls.length; i++) {
          const wb = maze.cellWalls[i] as number
          clearBits += (wb & 1) === 0 ? 1 : 0
          clearBits += (wb & 2) === 0 ? 1 : 0
          clearBits += (wb & 4) === 0 ? 1 : 0
          clearBits += (wb & 8) === 0 ? 1 : 0
        }
        expect(clearBits).toBe(2 * (w * h - 1))
      }),
    )
  })

  it(`${algoId}: preserves perimeter walls`, () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const maze = gen(w, h, seed, createRng(seed))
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

  it(`${algoId}: walls are symmetric (A→B open ⇔ B→A open)`, () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const maze = gen(w, h, seed, createRng(seed))
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const a = maze.cellWalls[y * w + x] as number
            if ((a & 2) === 0 && x + 1 < w) {
              const b = maze.cellWalls[y * w + x + 1] as number
              expect(b & 8).toBe(0)
            }
            if ((a & 4) === 0 && y + 1 < h) {
              const b = maze.cellWalls[(y + 1) * w + x] as number
              expect(b & 1).toBe(0)
            }
          }
        }
      }),
    )
  })
}
