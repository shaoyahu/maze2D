/**
 * "这个迷宫是完美的吗？" 的公共属性断言。每个生成器的测试文件都
 * 调用 `mazeProperties(algoId, gen)` 来注册这套标准检查：
 *
 *   - 确定性（同一颗种子 → 位级别相同的墙）
 *   - 可达性（从起点出发的 BFS 能到达所有格子）
 *   - 生成树（恰好 2·(V-1) 个墙位为 0）
 *   - 边界完整（外墙保留）
 *   - 墙位对称（A→B 通 ⇔ B→A 通）
 *
 * 把这些断言集中在一处，意味着新生成器只需满足同一份契约；不满足
 * 时，失败会指到对应算法的测试文件上。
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
  it(`${algoId}: 确定性 —— 同一颗种子产出位级别相同的墙`, () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const a = gen(w, h, seed, createRng(seed))
        const b = gen(w, h, seed, createRng(seed))
        expect(a.cellWalls).toEqual(b.cellWalls)
      }),
    )
  })

  it(`${algoId}: 从起点出发可达所有格子`, () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const maze = gen(w, h, seed, createRng(seed))
        expect(bfsReachable(maze).size).toBe(w * h)
      }),
    )
  })

  it(`${algoId}: 是生成树（恰好 2·(V-1) 个 0 墙位）`, () => {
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

  it(`${algoId}: 保留边界外墙`, () => {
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

  it(`${algoId}: 墙位对称（A→B 通 ⇔ B→A 通）`, () => {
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
