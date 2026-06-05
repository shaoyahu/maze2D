import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { generateDfs } from './dfs'
import { createRng } from '../rng'
import { bfsReachable } from '../pathfinding'
import { hasWall, idx } from '../grid'
import { Wall } from '../types'

describe('generateDfs —— 基础形态', () => {
  it('报告正确的尺寸和种子', () => {
    const maze = generateDfs(7, 5, 123, createRng(123))
    expect(maze.width).toBe(7)
    expect(maze.height).toBe(5)
    expect(maze.seed).toBe(123)
    expect(maze.algorithm).toBe('dfs')
    expect(maze.cellWalls).toHaveLength(35)
  })

  it('把起点放在 (0,0)，终点放在 (w-1, h-1)', () => {
    const maze = generateDfs(4, 3, 1, createRng(1))
    expect(maze.start).toEqual({ x: 0, y: 0 })
    expect(maze.goal).toEqual({ x: 3, y: 2 })
  })

  it('维度非正时抛出', () => {
    expect(() => generateDfs(0, 5, 0, createRng(0))).toThrow(RangeError)
    expect(() => generateDfs(5, 0, 0, createRng(0))).toThrow(RangeError)
    expect(() => generateDfs(-1, 5, 0, createRng(0))).toThrow(RangeError)
  })

  it('1×1 迷宫只有一格且四面都有墙', () => {
    const maze = generateDfs(1, 1, 0, createRng(0))
    expect(maze.cellWalls[0]).toBe(Wall.All)
  })
})

describe('generateDfs —— 完美迷宫性质（属性测试）', () => {
  // 驱动属性的数据形状。
  const arbDims = fc.record({
    w: fc.integer({ min: 1, max: 20 }),
    h: fc.integer({ min: 1, max: 20 }),
    seed: fc.integer({ min: 0, max: 0xffffffff }),
  })

  it('确定性：同一 (w, h, seed) → 位级别相同的 cellWalls', () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const a = generateDfs(w, h, seed, createRng(seed))
        const b = generateDfs(w, h, seed, createRng(seed))
        expect(a.cellWalls).toEqual(b.cellWalls)
      }),
    )
  })

  it('从起点出发可达所有格子', () => {
    fc.assert(
      fc.property(arbDims, ({ w, h, seed }) => {
        const maze = generateDfs(w, h, seed, createRng(seed))
        const reached = bfsReachable(maze)
        expect(reached.size).toBe(w * h)
      }),
    )
  })

  it('是生成树：恰好 V-1 条通道（2*(V-1) 个 0 墙位）', () => {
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

  it('保留边界：每个边缘格子的外向墙都存在', () => {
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

  it('不同种子通常产出不同的迷宫', () => {
    // 无法廉价地证明"总是不同"，但对于 10×10 迷宫，只需翻转一位
    // 就有压倒性概率不同。我们采样几对并断言至少有一对不同。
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

describe('generateDfs —— 墙位对称（健全性检查）', () => {
  it('若 A→B 打通，则 B→A 也必须打通', () => {
    const maze = generateDfs(6, 6, 99, createRng(99))
    for (let y = 0; y < maze.height; y++) {
      for (let x = 0; x < maze.width; x++) {
        const a = maze.cellWalls[idx(maze.width, x, y)] as number
        // A 上有东向通道？
        if ((a & Wall.E) === 0) {
          // 那么 B (x+1, y) 上的西向通道也必须开放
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
