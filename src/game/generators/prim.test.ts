import { describe, expect, it } from 'vitest'
import { generatePrim } from './prim'
import { createRng } from '../rng'
import { Wall } from '../types'
import { mazeProperties } from '../__tests__/maze-properties'

describe('generatePrim —— 基础形态', () => {
  it('报告正确的尺寸、种子和算法标签', () => {
    const maze = generatePrim(6, 4, 7, createRng(7))
    expect(maze.width).toBe(6)
    expect(maze.height).toBe(4)
    expect(maze.seed).toBe(7)
    expect(maze.algorithm).toBe('prim')
    expect(maze.cellWalls).toHaveLength(24)
  })

  it('把起点放在 (0,0)，终点放在 (w-1, h-1)', () => {
    const maze = generatePrim(5, 5, 1, createRng(1))
    expect(maze.start).toEqual({ x: 0, y: 0 })
    expect(maze.goal).toEqual({ x: 4, y: 4 })
  })

  it('维度非正时抛出', () => {
    expect(() => generatePrim(0, 5, 0, createRng(0))).toThrow(RangeError)
    expect(() => generatePrim(5, 0, 0, createRng(0))).toThrow(RangeError)
    expect(() => generatePrim(-1, 5, 0, createRng(0))).toThrow(RangeError)
  })

  it('1×1 迷宫只有一格且四面有墙', () => {
    const maze = generatePrim(1, 1, 0, createRng(0))
    expect(maze.cellWalls[0]).toBe(Wall.All)
  })
})

describe('generatePrim —— 完美迷宫性质', () => {
  mazeProperties('prim', generatePrim)
})
