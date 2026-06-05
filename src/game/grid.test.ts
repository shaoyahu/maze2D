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
  it('是行优先', () => {
    expect(idx(10, 0, 0)).toBe(0)
    expect(idx(10, 9, 0)).toBe(9)
    expect(idx(10, 0, 1)).toBe(10)
    expect(idx(10, 5, 3)).toBe(35)
  })
})

describe('inBounds', () => {
  it('接受内部和边缘格子', () => {
    expect(inBounds(3, 3, 0, 0)).toBe(true)
    expect(inBounds(3, 3, 2, 2)).toBe(true)
    expect(inBounds(3, 3, 1, 1)).toBe(true)
  })

  it('拒绝越界格子', () => {
    expect(inBounds(3, 3, -1, 0)).toBe(false)
    expect(inBounds(3, 3, 0, -1)).toBe(false)
    expect(inBounds(3, 3, 3, 0)).toBe(false)
    expect(inBounds(3, 3, 0, 3)).toBe(false)
  })
})

describe('wallBitFor', () => {
  it('把每个方向映射到对应位', () => {
    expect(wallBitFor('N')).toBe(Wall.N)
    expect(wallBitFor('E')).toBe(Wall.E)
    expect(wallBitFor('S')).toBe(Wall.S)
    expect(wallBitFor('W')).toBe(Wall.W)
  })
})

describe('directionFromDelta', () => {
  it('把单位偏移映射到正确的方向', () => {
    expect(directionFromDelta(1, 0)).toBe('E')
    expect(directionFromDelta(-1, 0)).toBe('W')
    expect(directionFromDelta(0, 1)).toBe('S')
    expect(directionFromDelta(0, -1)).toBe('N')
  })
})

describe('createBuilder', () => {
  it('初始时所有墙都存在（Wall.All）', () => {
    const b = createBuilder(4, 3)
    expect(b.walls).toHaveLength(12)
    for (let i = 0; i < b.walls.length; i++) {
      expect(b.walls[i]).toBe(Wall.All)
    }
  })
})

describe('hasWall', () => {
  it('反映当前墙位', () => {
    const b = createBuilder(2, 2)
    const c = { x: 0, y: 0 }
    expect(hasWall(b.walls, b.width, c, 'N')).toBe(true)
    carveBetween(b, c, { x: 1, y: 0 })
    expect(hasWall(b.walls, b.width, c, 'E')).toBe(false)
  })
})

describe('carveBetween', () => {
  it('清除相邻一对两侧的墙', () => {
    const b = createBuilder(3, 3)
    carveBetween(b, { x: 1, y: 1 }, { x: 2, y: 1 })
    expect(hasWall(b.walls, b.width, { x: 1, y: 1 }, 'E')).toBe(false)
    expect(hasWall(b.walls, b.width, { x: 2, y: 1 }, 'W')).toBe(false)
    // 其他方向依然存在
    expect(hasWall(b.walls, b.width, { x: 1, y: 1 }, 'N')).toBe(true)
    expect(hasWall(b.walls, b.width, { x: 1, y: 1 }, 'S')).toBe(true)
    expect(hasWall(b.walls, b.width, { x: 1, y: 1 }, 'W')).toBe(true)
  })

  it('不论参数顺序都对称（同一方向对内）', () => {
    const a = createBuilder(3, 3)
    const b = createBuilder(3, 3)
    carveBetween(a, { x: 0, y: 0 }, { x: 1, y: 0 })
    carveBetween(b, { x: 1, y: 0 }, { x: 0, y: 0 })
    expect(a.walls).toEqual(b.walls)
  })

  it('在两格不相邻时抛出', () => {
    const b = createBuilder(3, 3)
    expect(() => carveBetween(b, { x: 0, y: 0 }, { x: 2, y: 0 })).toThrow()
    expect(() => carveBetween(b, { x: 0, y: 0 }, { x: 0, y: 0 })).toThrow()
    expect(() => carveBetween(b, { x: 0, y: 0 }, { x: 1, y: 1 })).toThrow()
  })
})

describe('neighbors', () => {
  it('内部格子返回 4 个邻居', () => {
    expect(neighbors(5, 5, { x: 2, y: 2 })).toHaveLength(4)
  })

  it('角落格子返回 2 个邻居', () => {
    expect(neighbors(5, 5, { x: 0, y: 0 })).toHaveLength(2)
  })

  it('边缘格子返回 3 个邻居', () => {
    expect(neighbors(5, 5, { x: 2, y: 0 })).toHaveLength(3)
  })

  it('在界内时返回四个基本方向的邻居', () => {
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
  it('反方向成对出现', () => {
    for (const dir of ALL_DIRS) {
      expect(OPPOSITE[OPPOSITE[dir]]).toBe(dir)
    }
  })
})
