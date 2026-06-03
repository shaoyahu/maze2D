import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { attemptMove, spawnPlayer, startTween, stepTween } from './movement'
import { generateDfs } from './generators/dfs'
import { createRng } from './rng'
import { type Direction } from './types'
import { ALL_DIRS } from './grid'

describe('attemptMove — basic cases', () => {
  it('returns "blocked" when there is a wall in the chosen direction', () => {
    // Fresh maze, every wall up: (0,0) can't move anywhere.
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

  it('returns "moved" to the correct neighbor when the wall is open', () => {
    const maze = generateDfs(2, 2, 1, createRng(1))
    // Find any direction that is open from (0,0)
    const openDir = ALL_DIRS.find((d) => {
      const r = attemptMove(maze, { x: 0, y: 0 }, d)
      return r.kind !== 'blocked'
    })
    expect(openDir).toBeDefined()
    const r = attemptMove(maze, { x: 0, y: 0 }, openDir as Direction)
    expect(r.kind).toBe('moved')
  })

  it('returns "won" when the move would land on the goal cell', () => {
    // 2x2 maze with all walls up except E of (0,0) and W of (1,0)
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
})

describe('attemptMove — property: never leaves the grid', () => {
  it('every result is either a neighbor cell inside the maze or a blocked attempt', () => {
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
                // must be a cardinal neighbor (distance 1)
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
  it('returns the input unchanged when there is no tween', () => {
    const p = spawnPlayer({ x: 3, y: 4 })
    const next = stepTween(p, 0.016)
    expect(next).toBe(p)
  })

  it('advances `t` proportionally to dt', () => {
    const p = { ...spawnPlayer({ x: 0, y: 0 }), tween: startTween({ x: 0, y: 0 }, { x: 1, y: 0 }) }
    const after = stepTween(p, 0.06) // half of the default 0.12s duration
    expect(after.tween).not.toBeNull()
    const tw = after.tween as NonNullable<typeof after.tween>
    expect(tw.t).toBeCloseTo(0.5, 5)
    expect(after.visualX).toBeCloseTo(0.5, 5)
    expect(after.visualY).toBe(0)
  })

  it('clears the tween and snaps the cell when t reaches 1', () => {
    const p = { ...spawnPlayer({ x: 0, y: 0 }), tween: startTween({ x: 0, y: 0 }, { x: 1, y: 0 }) }
    const after = stepTween(p, 0.2) // well past the 0.12s duration
    expect(after.tween).toBeNull()
    expect(after.cell).toEqual({ x: 1, y: 0 })
    expect(after.visualX).toBe(1)
    expect(after.visualY).toBe(0)
  })

  it('clamps huge dt values to avoid teleporting on tab switch', () => {
    const p = { ...spawnPlayer({ x: 0, y: 0 }), tween: startTween({ x: 0, y: 0 }, { x: 1, y: 0 }) }
    const after = stepTween(p, 100)
    expect(after.tween).toBeNull()
    expect(after.cell).toEqual({ x: 1, y: 0 })
  })

  it('snaps immediately when duration is 0 (prefers-reduced-motion path)', () => {
    const p = { ...spawnPlayer({ x: 0, y: 0 }), tween: startTween({ x: 0, y: 0 }, { x: 1, y: 0 }, 0) }
    const after = stepTween(p, 0.001)
    expect(after.tween).toBeNull()
    expect(after.cell).toEqual({ x: 1, y: 0 })
    expect(after.visualX).toBe(1)
    expect(after.visualY).toBe(0)
  })

  it('never returns a tween past 1.0', () => {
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

  it('does not mutate the input player', () => {
    const p = { ...spawnPlayer({ x: 0, y: 0 }), tween: startTween({ x: 0, y: 0 }, { x: 1, y: 0 }) }
    const snapshot = JSON.stringify(p)
    stepTween(p, 0.05)
    expect(JSON.stringify(p)).toBe(snapshot)
  })
})

describe('spawnPlayer', () => {
  it('places the player at the given cell with no tween, facing south', () => {
    const p = spawnPlayer({ x: 5, y: 7 })
    expect(p.cell).toEqual({ x: 5, y: 7 })
    expect(p.visualX).toBe(5)
    expect(p.visualY).toBe(7)
    expect(p.tween).toBeNull()
    expect(p.facing).toBe('S')
  })
})
