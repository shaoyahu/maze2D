import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { attemptMove, spawnPlayer, startTween, stepTween } from './movement'
import { generateDfs } from './generators/dfs'
import { createRng } from './rng'
import { type Direction } from './types'
import { ALL_DIRS } from './grid'

describe('attemptMove —— 基本情况', () => {
  it('所选方向有墙时返回 "blocked"', () => {
    // 新迷宫所有墙都存在：(0, 0) 哪里都走不了。
    const maze = {
      width: 2,
      height: 2,
      cellWalls: new Uint8Array(4).fill(0b1111),
      seed: 0,
      algorithm: 'dfs' as const,
      start: { x: 0, y: 0 },
      goal: { x: 1, y: 1 },
    }
    expect(attemptMove(maze, { x: 0, y: 0 }, 'E')).toEqual({ kind: 'blocked' })
  })

  it('墙打通时返回 "moved"，且目标格是正确邻居', () => {
    const maze = generateDfs(2, 2, 1, createRng(1))
    // 找出从 (0, 0) 出发的任意打通方向
    const openDir = ALL_DIRS.find((d) => {
      const r = attemptMove(maze, { x: 0, y: 0 }, d)
      return r.kind !== 'blocked'
    })
    expect(openDir).toBeDefined()
    const r = attemptMove(maze, { x: 0, y: 0 }, openDir as Direction)
    expect(r.kind).toBe('moved')
  })

  it('当一步会落在终点格上时返回 "won"', () => {
    // 2×2 迷宫，除 (0,0) 的东墙和 (1,0) 的西墙外其余都有墙
    const walls = new Uint8Array(4).fill(0b1111)
    walls[0] = (walls[0] as number) & ~0b0010
    walls[1] = (walls[1] as number) & ~0b1000
    const m2 = {
      width: 2,
      height: 2,
      cellWalls: walls,
      seed: 0,
      algorithm: 'dfs' as const,
      start: { x: 0, y: 0 },
      goal: { x: 1, y: 0 },
    }
    const r = attemptMove(m2, { x: 0, y: 0 }, 'E')
    expect(r.kind).toBe('won')
    if (r.kind === 'won') {
      expect(r.to).toEqual({ x: 1, y: 0 })
    }
  })

  it('from 越界时返回 "blocked"，不会吐出越界 to', () => {
    // 真实回归保护：没有这层守护时 `hasWall` 读到 undefined 会
    // 误判无墙，并返回 `{ kind: 'moved', to: <越界> }`。
    const maze = {
      width: 2,
      height: 2,
      cellWalls: new Uint8Array(4).fill(0),
      seed: 0,
      algorithm: 'dfs' as const,
      start: { x: 0, y: 0 },
      goal: { x: 1, y: 1 },
    }
    expect(attemptMove(maze, { x: -1, y: 0 }, 'E')).toEqual({ kind: 'blocked' })
    expect(attemptMove(maze, { x: 0, y: -1 }, 'S')).toEqual({ kind: 'blocked' })
    expect(attemptMove(maze, { x: 2, y: 0 }, 'E')).toEqual({ kind: 'blocked' })
    expect(attemptMove(maze, { x: 0, y: 2 }, 'S')).toEqual({ kind: 'blocked' })
  })
})

describe('attemptMove —— 属性：永不离开网格', () => {
  it('结果要么是网格内的邻居格，要么是被阻挡的尝试', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 0, max: 0xffffffff }),
        (w, h, seed) => {
          const maze = generateDfs(w, h, seed, createRng(seed))
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              for (const dir of ALL_DIRS) {
                const r = attemptMove(maze, { x, y }, dir)
                if (r.kind === 'blocked') continue
                expect(r.to.x).toBeGreaterThanOrEqual(0)
                expect(r.to.x).toBeLessThan(w)
                expect(r.to.y).toBeGreaterThanOrEqual(0)
                expect(r.to.y).toBeLessThan(h)
                // 必须是基本方向邻居（距离 1）
                const dx = Math.abs(r.to.x - x)
                const dy = Math.abs(r.to.y - y)
                expect(dx + dy).toBe(1)
              }
            }
          }
        },
      ),
    )
  })
})

describe('stepTween', () => {
  it('当没有补间时原样返回输入', () => {
    const p = spawnPlayer({ x: 3, y: 4 })
    const next = stepTween(p, 0.016)
    expect(next).toBe(p)
  })

  it('按 dt 比例推进 t', () => {
    const p = { ...spawnPlayer({ x: 0, y: 0 }), tween: startTween({ x: 0, y: 0 }, { x: 1, y: 0 }) }
    const after = stepTween(p, 0.06) // 默认 0.12s 的一半
    expect(after.tween).not.toBeNull()
    const tw = after.tween as NonNullable<typeof after.tween>
    expect(tw.t).toBeCloseTo(0.5, 5)
    expect(after.visualX).toBeCloseTo(0.5, 5)
    expect(after.visualY).toBe(0)
  })

  it('t 达到 1 时清空补间并把 cell 吸附到终点', () => {
    const p = { ...spawnPlayer({ x: 0, y: 0 }), tween: startTween({ x: 0, y: 0 }, { x: 1, y: 0 }) }
    const after = stepTween(p, 0.2) // 远超 0.12s 的时长
    expect(after.tween).toBeNull()
    expect(after.cell).toEqual({ x: 1, y: 0 })
    expect(after.visualX).toBe(1)
    expect(after.visualY).toBe(0)
  })

  it('夹紧过大的 dt，避免切回标签页时瞬移', () => {
    const p = { ...spawnPlayer({ x: 0, y: 0 }), tween: startTween({ x: 0, y: 0 }, { x: 1, y: 0 }) }
    const after = stepTween(p, 100)
    expect(after.tween).toBeNull()
    expect(after.cell).toEqual({ x: 1, y: 0 })
  })

  it('duration 为 0 时立即吸附（prefers-reduced-motion 路径）', () => {
    const p = { ...spawnPlayer({ x: 0, y: 0 }), tween: startTween({ x: 0, y: 0 }, { x: 1, y: 0 }, 0) }
    const after = stepTween(p, 0.001)
    expect(after.tween).toBeNull()
    expect(after.cell).toEqual({ x: 1, y: 0 })
    expect(after.visualX).toBe(1)
    expect(after.visualY).toBe(0)
  })

  it('返回的补间 t 永远不超过 1.0', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 5, noNaN: true }),
        (dt) => {
          const p = { ...spawnPlayer({ x: 0, y: 0 }), tween: startTween({ x: 0, y: 0 }, { x: 1, y: 0 }) }
          const after = stepTween(p, dt)
          if (after.tween) {
            expect(after.tween.t).toBeLessThanOrEqual(1)
          } else {
            expect(after.cell).toEqual({ x: 1, y: 0 })
          }
        },
      ),
    )
  })

  it('不会修改入参 player', () => {
    const p = { ...spawnPlayer({ x: 0, y: 0 }), tween: startTween({ x: 0, y: 0 }, { x: 1, y: 0 }) }
    const snapshot = JSON.stringify(p)
    stepTween(p, 0.05)
    expect(JSON.stringify(p)).toBe(snapshot)
  })
})

describe('spawnPlayer', () => {
  it('把玩家放在指定格，没有补间，朝南', () => {
    const p = spawnPlayer({ x: 5, y: 7 })
    expect(p.cell).toEqual({ x: 5, y: 7 })
    expect(p.visualX).toBe(5)
    expect(p.visualY).toBe(7)
    expect(p.tween).toBeNull()
    expect(p.facing).toBe('S')
  })
})
