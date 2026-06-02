import { describe, expect, it } from 'vitest'
import {
  ALL_DIRS,
  carveBetween,
  createBuilder,
  directionFromDelta,
  hasWall,
  idx,
  inBounds,
  neighbors,
  wallBitFor,
} from './grid'
import { OPPOSITE, Wall } from './types'

describe('idx', () => {
  it('is row-major', () => {
    expect(idx(10, 0, 0)).toBe(0)
    expect(idx(10, 9, 0)).toBe(9)
    expect(idx(10, 0, 1)).toBe(10)
    expect(idx(10, 5, 3)).toBe(35)
  })
})

describe('inBounds', () => {
  it('accepts interior and edge cells', () => {
    expect(inBounds(3, 3, 0, 0)).toBe(true)
    expect(inBounds(3, 3, 2, 2)).toBe(true)
    expect(inBounds(3, 3, 1, 1)).toBe(true)
  })

  it('rejects out-of-range cells', () => {
    expect(inBounds(3, 3, -1, 0)).toBe(false)
    expect(inBounds(3, 3, 0, -1)).toBe(false)
    expect(inBounds(3, 3, 3, 0)).toBe(false)
    expect(inBounds(3, 3, 0, 3)).toBe(false)
  })
})

describe('wallBitFor', () => {
  it('maps each direction to its bit', () => {
    expect(wallBitFor('N')).toBe(Wall.N)
    expect(wallBitFor('E')).toBe(Wall.E)
    expect(wallBitFor('S')).toBe(Wall.S)
    expect(wallBitFor('W')).toBe(Wall.W)
  })
})

describe('directionFromDelta', () => {
  it('maps unit deltas to the correct cardinal direction', () => {
    expect(directionFromDelta(1, 0)).toBe('E')
    expect(directionFromDelta(-1, 0)).toBe('W')
    expect(directionFromDelta(0, 1)).toBe('S')
    expect(directionFromDelta(0, -1)).toBe('N')
  })
})

describe('createBuilder', () => {
  it('starts with every wall up (Wall.All)', () => {
    const b = createBuilder(4, 3)
    expect(b.walls).toHaveLength(12)
    for (let i = 0; i < b.walls.length; i++) {
      expect(b.walls[i]).toBe(Wall.All)
    }
  })
})

describe('hasWall', () => {
  it('reflects the current bit', () => {
    const b = createBuilder(2, 2)
    const c = { x: 0, y: 0 }
    expect(hasWall(b.walls, b.width, c, 'N')).toBe(true)
    carveBetween(b, c, { x: 1, y: 0 })
    expect(hasWall(b.walls, b.width, c, 'E')).toBe(false)
  })
})

describe('carveBetween', () => {
  it('clears the wall on both sides of an adjacent pair', () => {
    const b = createBuilder(3, 3)
    carveBetween(b, { x: 1, y: 1 }, { x: 2, y: 1 })
    expect(hasWall(b.walls, b.width, { x: 1, y: 1 }, 'E')).toBe(false)
    expect(hasWall(b.walls, b.width, { x: 2, y: 1 }, 'W')).toBe(false)
    // other directions still up
    expect(hasWall(b.walls, b.width, { x: 1, y: 1 }, 'N')).toBe(true)
    expect(hasWall(b.walls, b.width, { x: 1, y: 1 }, 'S')).toBe(true)
    expect(hasWall(b.walls, b.width, { x: 1, y: 1 }, 'W')).toBe(true)
  })

  it('is symmetric regardless of argument order (within each direction pair)', () => {
    const a = createBuilder(3, 3)
    const b = createBuilder(3, 3)
    carveBetween(a, { x: 0, y: 0 }, { x: 1, y: 0 })
    carveBetween(b, { x: 1, y: 0 }, { x: 0, y: 0 })
    expect(a.walls).toEqual(b.walls)
  })

  it('throws on non-adjacent cells', () => {
    const b = createBuilder(3, 3)
    expect(() => carveBetween(b, { x: 0, y: 0 }, { x: 2, y: 0 })).toThrow()
    expect(() => carveBetween(b, { x: 0, y: 0 }, { x: 0, y: 0 })).toThrow()
    expect(() => carveBetween(b, { x: 0, y: 0 }, { x: 1, y: 1 })).toThrow()
  })
})

describe('neighbors', () => {
  it('returns 4 for an interior cell', () => {
    expect(neighbors(5, 5, { x: 2, y: 2 })).toHaveLength(4)
  })

  it('returns 2 for a corner cell', () => {
    expect(neighbors(5, 5, { x: 0, y: 0 })).toHaveLength(2)
  })

  it('returns 3 for an edge cell', () => {
    expect(neighbors(5, 5, { x: 2, y: 0 })).toHaveLength(3)
  })

  it('returned neighbors are the four cardinal cells when in bounds', () => {
    const out = neighbors(10, 10, { x: 5, y: 5 })
    expect(out).toEqual(
      expect.arrayContaining([
        { x: 5, y: 4 },
        { x: 5, y: 6 },
        { x: 4, y: 5 },
        { x: 6, y: 5 },
      ]),
    )
  })
})

describe('OPPOSITE / wallBitFor', () => {
  it('opposites come in pairs', () => {
    for (const dir of ALL_DIRS) {
      expect(OPPOSITE[OPPOSITE[dir]]).toBe(dir)
    }
  })
})
