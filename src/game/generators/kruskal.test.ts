import { describe, expect, it } from 'vitest'
import { generateKruskal } from './kruskal'
import { createRng } from '../rng'
import { Wall } from '../types'
import { mazeProperties } from '../__tests__/maze-properties'

describe('generateKruskal —— 基础形态', () => {
  it('报告正确的尺寸、种子和算法标签', () => {
    const maze = generateKruskal(6, 4, 7, createRng(7))
    expect(maze.width).toBe(6)
    expect(maze.height).toBe(4)
    expect(maze.seed).toBe(7)
    expect(maze.algorithm).toBe('kruskal')
    expect(maze.cellWalls).toHaveLength(24)
  })

  it('把起点放在 (0,0)，终点放在 (w-1, h-1)', () => {
    const maze = generateKruskal(5, 5, 1, createRng(1))
    expect(maze.start).toEqual({ x: 0, y: 0 })
    expect(maze.goal).toEqual({ x: 4, y: 4 })
  })

  it('维度非正时抛出', () => {
    expect(() => generateKruskal(0, 5, 0, createRng(0))).toThrow(RangeError)
    expect(() => generateKruskal(5, 0, 0, createRng(0))).toThrow(RangeError)
  })

  it('1×1 迷宫只有一格且四面有墙', () => {
    const maze = generateKruskal(1, 1, 0, createRng(0))
    expect(maze.cellWalls[0]).toBe(Wall.All)
  })

  it('2×2 迷宫恰好有 3 条通道 (= V-1)', () => {
    const maze = generateKruskal(2, 2, 1, createRng(1))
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

describe('generateKruskal —— 完美迷宫性质', () => {
  mazeProperties('kruskal', generateKruskal)
})
