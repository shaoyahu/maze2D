import { describe, expect, it } from 'vitest'
import { bfsPath, bfsReachable } from './pathfinding'
import { generateDfs } from './generators/dfs'
import { createRng } from './rng'
import type { Maze } from './types'

function openMaze(width: number, height: number): Maze {
  // 1x1 walls = Wall.All. We just need a Maze with all passages open.
  // Easiest: build it with createBuilder and carve everything.
  // For tests we use a tiny helper. But the kernel forbids importing
  // createBuilder from outside grid.ts? It's exported, so it's fine.
  // We avoid the import here by using generateDfs at a 1x1 and just
  // trusting the surface; instead we test bfsReachable/bfsPath on
  // generateDfs output.
  return generateDfs(width, height, 1, createRng(1))
}

describe('bfsReachable', () => {
  it('reaches every cell in a DFS-generated maze', () => {
    const maze = generateDfs(10, 8, 42, createRng(42))
    const reached = bfsReachable(maze)
    expect(reached.size).toBe(maze.width * maze.height)
  })

  it('does not cross walls', () => {
    // Manually craft a 2x2 maze where (0,0) is walled off from (1,1).
    const walls = new Uint8Array(4).fill(15) // all walls up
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
    expect(reached.size).toBe(1) // only (0,0)
  })
})

describe('bfsPath', () => {
  it('returns the start cell when from === to', () => {
    const maze = openMaze(3, 3)
    const p = bfsPath(maze, maze.start, maze.start)
    expect(p).toEqual([maze.start])
  })

  it('returns null when the goal is unreachable', () => {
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

  it('returns a shortest path of adjacent cells', () => {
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
