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

describe('parseHandLayout —— 基础形态', () => {
  it('产出与布局尺寸一致的迷宫', () => {
    const m = parseHandLayout(['#S#', '# #', '#G#'])
    expect(m.width).toBe(3)
    expect(m.height).toBe(3)
  })

  it('把起点和终点放在 S / G 标记的位置', () => {
    const m = parseHandLayout(['S#G'])
    expect(m.start).toEqual({ x: 0, y: 0 })
    expect(m.goal).toEqual({ x: 2, y: 0 })
  })

  it('墙格四面都有墙，无法从任何一侧进入', () => {
    // 1×3 布局：S、#、G。中间那一格是墙。
    const m = parseHandLayout(['S#G'])
    // 墙格无法从任一侧进入。
    expect(hasWall(m.cellWalls, m.width, { x: 0, y: 0 }, 'E')).toBe(true)
    expect(hasWall(m.cellWalls, m.width, { x: 2, y: 0 }, 'W')).toBe(true)
  })

  it('在相邻开放格子之间打通通道（北/南/东/西）', () => {
    const m = parseHandLayout(['S ', ' G'])
    // 东边是开放邻居。
    expect(hasWall(m.cellWalls, m.width, { x: 0, y: 0 }, 'E')).toBe(false)
    // 南边是开放邻居（同列向下）。
    expect(hasWall(m.cellWalls, m.width, { x: 1, y: 0 }, 'S')).toBe(false)
    // 对称：南格可以向北走回来。
    expect(hasWall(m.cellWalls, m.width, { x: 1, y: 1 }, 'N')).toBe(false)
  })
})

describe('parseHandLayout —— 输入校验', () => {
  it('空布局时抛出', () => {
    expect(() => parseHandLayout([])).toThrow()
  })

  it('缺少起点标记时抛出', () => {
    expect(() => parseHandLayout(['##', '#G'])).toThrow(/S/)
  })

  it('缺少终点标记时抛出', () => {
    expect(() => parseHandLayout(['S#', '##'])).toThrow(/G/)
  })

  it('行宽不一时抛出', () => {
    expect(() => parseHandLayout(['S  G', '###'])).toThrow(/第 1 行/)
  })

  it('多于一个 S 时抛出', () => {
    expect(() => parseHandLayout(['S S', '  G'])).toThrow(/S/)
  })

  it('多于一个 G 时抛出', () => {
    expect(() => parseHandLayout(['S  ', ' G ', ' G '])).toThrow(/G/)
  })
})

describe('parseHandLayout —— 所有内置人工关卡都可解', () => {
  it('所有人工设计的关卡都存在从 S 到 G 的路径', () => {
    for (const id of HAND_LEVEL_IDS) {
      const m = parseHandLayout(HAND_LEVELS[id])
      const path = bfsPath(m, m.start, m.goal)
      expect(path, `关卡 ${id} 应该是可解的`).not.toBeNull()
    }
  })
})

describe('LEVELS 元数据', () => {
  it('以 procedural 和 endless 两种模式开头', () => {
    expect(LEVELS[0]?.id).toBe('procedural')
    expect(LEVELS[1]?.id).toBe('endless')
  })

  it('至少有一个手工关卡', () => {
    const hand = LEVELS.filter(
      (l) => l.id !== 'procedural' && l.id !== 'endless',
    )
    expect(hand.length).toBeGreaterThan(0)
  })

  it('每条记录都拥有非空的名字', () => {
    for (const l of LEVELS) {
      expect(l.name.length).toBeGreaterThan(0)
    }
  })
})

describe('endlessSize', () => {
  it('从配置的基准尺寸开始', () => {
    expect(endlessSize(0)).toBe(ENDLESS_START_SIZE)
  })

  it('每升一级难度就增加 ENDLESS_SIZE_STEP', () => {
    expect(endlessSize(1)).toBe(ENDLESS_START_SIZE + ENDLESS_SIZE_STEP)
    expect(endlessSize(2)).toBe(ENDLESS_START_SIZE + 2 * ENDLESS_SIZE_STEP)
  })

  it('封顶尺寸，避免迷宫变得不可玩', () => {
    expect(endlessSize(1000)).toBeLessThanOrEqual(60)
  })
})

describe('buildLevelMaze', () => {
  it('procedural 模式使用用户的算法 + 尺寸', () => {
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

  it('手工关卡返回解析后的布局', () => {
    const m = buildLevelMaze('level-1', {
      algorithm: 'dfs',
      size: 30,
      seed: 1,
      difficulty: 0,
    })
    // level-1 在第 1 行以 '#S' 开头。
    expect(m.start).toEqual({ x: 1, y: 1 })
  })

  it('endless 模式下尺寸随难度增长', () => {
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
