import { describe, expect, it } from 'vitest'
import { hasWall } from './grid'
import { bfsPath } from './pathfinding'
import {
  ENDLESS_SIZE_STEP,
  ENDLESS_START_SIZE,
  HAND_LEVEL_IDS,
  HAND_LEVELS,
  LEVELS,
  buildLevelMaze,
  endlessSize,
  parseHandLayout,
} from './levels'

describe('parseHandLayout — basic shape', () => {
  it('produces a maze with the layout dimensions', () => {
    const m = parseHandLayout(['#S#', '# #', '#G#'])
    expect(m.width).toBe(3)
    expect(m.height).toBe(3)
  })

  it('places the start and goal where the S / G markers were', () => {
    const m = parseHandLayout(['S#G'])
    expect(m.start).toEqual({ x: 0, y: 0 })
    expect(m.goal).toEqual({ x: 2, y: 0 })
  })

  it('keeps wall cells fully walled on all four sides', () => {
    // A 1x3 layout: S, #, G. The middle cell is a wall.
    const m = parseHandLayout(['S#G'])
    // The wall cell cannot be entered from either side.
    expect(hasWall(m.cellWalls, m.width, { x: 0, y: 0 }, 'E')).toBe(true)
    expect(hasWall(m.cellWalls, m.width, { x: 2, y: 0 }, 'W')).toBe(true)
  })

  it('carves passages between adjacent open cells (N/S/E/W)', () => {
    const m = parseHandLayout(['S ', ' G'])
    // Open neighbor to the east.
    expect(hasWall(m.cellWalls, m.width, { x: 0, y: 0 }, 'E')).toBe(false)
    // Open neighbor to the south (across the wrap at the same column).
    expect(hasWall(m.cellWalls, m.width, { x: 1, y: 0 }, 'S')).toBe(false)
    // Symmetric: the south cell can walk back north.
    expect(hasWall(m.cellWalls, m.width, { x: 1, y: 1 }, 'N')).toBe(false)
  })
})

describe('parseHandLayout — input validation', () => {
  it('throws on an empty layout', () => {
    expect(() => parseHandLayout([])).toThrow()
  })

  it('throws when no start marker is present', () => {
    expect(() => parseHandLayout(['##', '#G'])).toThrow(/S/)
  })

  it('throws when no goal marker is present', () => {
    expect(() => parseHandLayout(['S#', '##'])).toThrow(/G/)
  })

  it('throws on ragged rows', () => {
    expect(() => parseHandLayout(['S  G', '###'])).toThrow(/row 1/)
  })
})

describe('parseHandLayout — every shipped hand level is solvable', () => {
  it('all hand-designed levels have a path from S to G', () => {
    for (const id of HAND_LEVEL_IDS) {
      const m = parseHandLayout(HAND_LEVELS[id])
      const path = bfsPath(m, m.start, m.goal)
      expect(path, `level ${id} should be solvable`).not.toBeNull()
    }
  })
})

describe('LEVELS metadata', () => {
  it('starts with the procedural and endless modes', () => {
    expect(LEVELS[0]?.id).toBe('procedural')
    expect(LEVELS[1]?.id).toBe('endless')
  })

  it('has at least one hand-designed level', () => {
    const hand = LEVELS.filter(
      (l) => l.id !== 'procedural' && l.id !== 'endless',
    )
    expect(hand.length).toBeGreaterThan(0)
  })

  it('every entry has a non-empty name', () => {
    for (const l of LEVELS) {
      expect(l.name.length).toBeGreaterThan(0)
    }
  })
})

describe('endlessSize', () => {
  it('starts at the configured baseline', () => {
    expect(endlessSize(0)).toBe(ENDLESS_START_SIZE)
  })

  it('grows by ENDLESS_SIZE_STEP per difficulty step', () => {
    expect(endlessSize(1)).toBe(ENDLESS_START_SIZE + ENDLESS_SIZE_STEP)
    expect(endlessSize(2)).toBe(ENDLESS_START_SIZE + 2 * ENDLESS_SIZE_STEP)
  })

  it('caps the size so the maze stays playable', () => {
    expect(endlessSize(1000)).toBeLessThanOrEqual(60)
  })
})

describe('buildLevelMaze', () => {
  it('uses the user algorithm + size for procedural', () => {
    const m = buildLevelMaze('procedural', {
      algorithm: 'wilson',
      size: 20,
      seed: 7,
      difficulty: 0,
    })
    expect(m.algorithm).toBe('wilson')
    expect(m.width).toBe(20)
    expect(m.height).toBe(20)
  })

  it('returns a parsed layout for hand-designed levels', () => {
    const m = buildLevelMaze('level-1', {
      algorithm: 'dfs',
      size: 30,
      seed: 1,
      difficulty: 0,
    })
    // level-1 starts with '#S' on row 1.
    expect(m.start).toEqual({ x: 1, y: 1 })
  })

  it('grows the grid with difficulty in endless mode', () => {
    const a = buildLevelMaze('endless', {
      algorithm: 'dfs',
      size: 30,
      seed: 1,
      difficulty: 0,
    })
    const b = buildLevelMaze('endless', {
      algorithm: 'dfs',
      size: 30,
      seed: 1,
      difficulty: 5,
    })
    expect(b.width).toBeGreaterThan(a.width)
  })
})
