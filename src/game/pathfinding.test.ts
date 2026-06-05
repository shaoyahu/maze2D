import { describe, expect, it } from 'vitest'
import { bfsPath, bfsReachable } from './pathfinding'
import { generateDfs } from './generators/dfs'
import { createRng } from './rng'
import type { Maze } from './types'

function openMaze(width: number, height: number): Maze {
  // 我们需要的只是一个"通道全开"的 Maze。最简单的办法是用
  // createBuilder 再凿通一切；为简单起见，这里直接调 generateDfs
  // 借它的输出。内核允许这么用。
  return generateDfs(width, height, 1, createRng(1))
}

describe('bfsReachable', () => {
  it('在 DFS 生成的迷宫里能到达所有格子', () => {
    const maze = generateDfs(10, 8, 42, createRng(42))
    const reached = bfsReachable(maze)
    expect(reached.size).toBe(maze.width * maze.height)
  })

  it('不会穿墙', () => {
    // 手搓一个 2×2 迷宫，使 (0, 0) 与 (1, 1) 完全隔开。
    const walls = new Uint8Array(4).fill(15) // 全部有墙
    const maze: Maze = {
      width: 2,
      height: 2,
      cellWalls: walls,
      seed: 0,
      algorithm: 'dfs',
      start: { x: 0, y: 0 },
      goal: { x: 1, y: 1 },
    }
    const reached = bfsReachable(maze)
    expect(reached.size).toBe(1) // 只有 (0, 0)
  })
})

describe('bfsPath', () => {
  it('当 from === to 时返回起点格', () => {
    const maze = openMaze(3, 3)
    const p = bfsPath(maze, maze.start, maze.start)
    expect(p).toEqual([maze.start])
  })

  it('当终点不可达时返回 null', () => {
    const walls = new Uint8Array(4).fill(15)
    const maze: Maze = {
      width: 2,
      height: 2,
      cellWalls: walls,
      seed: 0,
      algorithm: 'dfs',
      start: { x: 0, y: 0 },
      goal: { x: 1, y: 1 },
    }
    expect(bfsPath(maze)).toBeNull()
  })

  it('返回由相邻格子组成的最短路径', () => {
    const maze = generateDfs(8, 6, 7, createRng(7))
    const p = bfsPath(maze)
    expect(p).not.toBeNull()
    const path = p as readonly { x: number; y: number }[]
    expect(path[0]).toEqual(maze.start)
    expect(path[path.length - 1]).toEqual(maze.goal)
    for (let i = 1; i < path.length; i++) {
      const dx = Math.abs((path[i]?.x ?? 0) - (path[i - 1]?.x ?? 0))
      const dy = Math.abs((path[i]?.y ?? 0) - (path[i - 1]?.y ?? 0))
      expect(dx + dy).toBe(1)
    }
  })
})
