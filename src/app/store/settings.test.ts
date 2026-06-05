import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  GRID_SIZES,
  STORAGE_KEY,
  isValidSettings,
  loadSettings,
  saveSettings,
} from './settings'

/** 一个仿照 Storage 接口的假存储。 */
function makeStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial))
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(k: string) {
      return map.get(k) ?? null
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null
    },
    removeItem(k: string) {
      map.delete(k)
    },
    setItem(k: string, v: string) {
      map.set(k, v)
    },
  }
}

describe('isValidSettings', () => {
  it('拒绝 null / 非对象', () => {
    expect(isValidSettings(null)).toBe(false)
    expect(isValidSettings('dfs')).toBe(false)
    expect(isValidSettings(42)).toBe(false)
  })

  it('拒绝缺字段的对象', () => {
    expect(
      isValidSettings({ algorithm: 'dfs', theme: 'auto', gridSize: 'medium' }),
    ).toBe(false)
  })

  it('拒绝缺 version 字段的旧 schema 负载', () => {
    // 真实回归保护：升级前写入的、没有 version 字段的旧 payload
    // 不会再被误判为合法 —— 这正是引入 version 字段的目的。
    expect(
      isValidSettings({
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
        moveMode: 'joystick',
      }),
    ).toBe(false)
  })

  it('拒绝 version 不匹配当前 schema 的负载', () => {
    // 旧版本号(比如升级前 v0、未来 v3)即使字段全,也不被接受;
    // `loadSettings` 会把它视为不兼容、回落默认值。
    expect(
      isValidSettings({
        version: 0,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
        moveMode: 'joystick',
      }),
    ).toBe(false)
  })

  it('拒绝未知的 algorithm', () => {
    expect(
      isValidSettings({
        version: 2,
        algorithm: 'magic',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
        moveMode: 'joystick',
      }),
    ).toBe(false)
  })

  it('拒绝未知的 theme', () => {
    expect(
      isValidSettings({
        version: 2,
        algorithm: 'dfs',
        theme: 'pink',
        gridSize: 'medium',
        level: 'procedural',
        moveMode: 'joystick',
      }),
    ).toBe(false)
  })

  it('拒绝未知的 gridSize', () => {
    expect(
      isValidSettings({
        version: 2,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'huge',
        level: 'procedural',
        moveMode: 'joystick',
      }),
    ).toBe(false)
  })

  it('拒绝未知的 level', () => {
    expect(
      isValidSettings({
        version: 2,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'level-99',
        moveMode: 'joystick',
      }),
    ).toBe(false)
  })
})

describe('loadSettings', () => {
  it('存储为空时返回默认值', () => {
    expect(loadSettings(makeStorage())).toEqual(DEFAULT_SETTINGS)
  })

  it('storage 为 null 时返回默认值', () => {
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS)
  })

  it('JSON 畸形时回落默认值', () => {
    const s = makeStorage({ [STORAGE_KEY]: '{not json' })
    expect(loadSettings(s)).toEqual(DEFAULT_SETTINGS)
  })

  it('形状不合法时回落默认值', () => {
    const s = makeStorage({ [STORAGE_KEY]: JSON.stringify({ algorithm: 'magic' }) })
    expect(loadSettings(s)).toEqual(DEFAULT_SETTINGS)
  })
})

describe('saveSettings', () => {
  it('storage 为 null 时什么也不做', () => {
    // 不抛、不留副作用。
    expect(() =>
      saveSettings(DEFAULT_SETTINGS, null),
    ).not.toThrow()
  })
})

describe('GRID_SIZES', () => {
  it('每个 grid size id 都对应一个正整数', () => {
    for (const id of Object.keys(GRID_SIZES) as Array<keyof typeof GRID_SIZES>) {
      const n = GRID_SIZES[id]
      expect(Number.isInteger(n)).toBe(true)
      expect(n).toBeGreaterThan(0)
    }
  })

  it('尺寸从小到大依次递增：small < medium < large', () => {
    expect(GRID_SIZES.small).toBeLessThan(GRID_SIZES.medium)
    expect(GRID_SIZES.medium).toBeLessThan(GRID_SIZES.large)
  })
})

describe('v2 schema with moveMode', () => {
  it('接受 v2 + 合法 moveMode=joystick', () => {
    expect(
      isValidSettings({
        version: 2,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
        moveMode: 'joystick',
      }),
    ).toBe(true)
  })

  it('接受 v2 + 合法 moveMode=keys', () => {
    expect(
      isValidSettings({
        version: 2,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
        moveMode: 'keys',
      }),
    ).toBe(true)
  })

  it('拒绝 v2 但缺 moveMode', () => {
    expect(
      isValidSettings({
        version: 2,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
      }),
    ).toBe(false)
  })

  it('拒绝 v2 + 非法 moveMode', () => {
    expect(
      isValidSettings({
        version: 2,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
        moveMode: 'invalid',
      }),
    ).toBe(false)
  })

  it('拒绝 v1 (旧 schema,即使字段全)', () => {
    expect(
      isValidSettings({
        version: 1,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
      }),
    ).toBe(false)
  })

  it('loadSettings 喂 v1 JSON 时回落默认值(含 moveMode=joystick)', () => {
    const storage = makeStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 1,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
      }),
    })
    expect(loadSettings(storage).moveMode).toBe('joystick')
  })

  it('loadSettings 喂 v2 JSON 时正确投影 moveMode=keys', () => {
    const storage = makeStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 2,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
        moveMode: 'keys',
      }),
    })
    const loaded = loadSettings(storage)
    expect(loaded.version).toBe(2)
    expect(loaded.moveMode).toBe('keys')
  })

  it('saveSettings 写出的 JSON 含 version=2 和 moveMode', () => {
    const storage = makeStorage()
    saveSettings(
      {
        version: 2,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
        moveMode: 'keys',
      },
      storage,
    )
    const raw = storage.getItem(STORAGE_KEY)
    expect(raw).not.toBeNull()
    const parsed = JSON.parse(raw as string)
    expect(parsed.version).toBe(2)
    expect(parsed.moveMode).toBe('keys')
  })
})
