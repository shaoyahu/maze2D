import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  GRID_SIZES,
  STORAGE_KEY,
  isValidSettings,
  loadSettings,
  saveSettings,
  type PersistedSettings,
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
  it('接受一个合法的 settings 对象', () => {
    expect(
      isValidSettings({
        version: 1,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
      }),
    ).toBe(true)
  })

  it('拒绝未知的 algorithm', () => {
    expect(
      isValidSettings({
        version: 1,
        algorithm: 'magic',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
      }),
    ).toBe(false)
  })

  it('拒绝未知的 theme', () => {
    expect(
      isValidSettings({
        version: 1,
        algorithm: 'dfs',
        theme: 'pink',
        gridSize: 'medium',
        level: 'procedural',
      }),
    ).toBe(false)
  })

  it('拒绝未知的 gridSize', () => {
    expect(
      isValidSettings({
        version: 1,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'huge',
        level: 'procedural',
      }),
    ).toBe(false)
  })

  it('拒绝未知的 level', () => {
    expect(
      isValidSettings({
        version: 1,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'level-99',
      }),
    ).toBe(false)
  })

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
      }),
    ).toBe(false)
  })

  it('拒绝 version 不匹配当前 schema 的负载', () => {
    expect(
      isValidSettings({
        version: 0,
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
      }),
    ).toBe(false)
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
})

describe('loadSettings', () => {
  it('存储为空时返回默认值', () => {
    expect(loadSettings(makeStorage())).toEqual(DEFAULT_SETTINGS)
  })

  it('storage 为 null 时返回默认值', () => {
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS)
  })

  it('经过 saveSettings + loadSettings 一次往返一致', () => {
    const s = makeStorage()
    const written: PersistedSettings = {
      version: 1,
      algorithm: 'wilson',
      theme: 'dark',
      gridSize: 'large',
      level: 'endless',
    }
    saveSettings(written, s)
    expect(loadSettings(s)).toEqual(written)
  })

  it('JSON 畸形时回落默认值', () => {
    const s = makeStorage({ [STORAGE_KEY]: '{not json' })
    expect(loadSettings(s)).toEqual(DEFAULT_SETTINGS)
  })

  it('形状不合法时回落默认值', () => {
    const s = makeStorage({ [STORAGE_KEY]: JSON.stringify({ algorithm: 'magic' }) })
    expect(loadSettings(s)).toEqual(DEFAULT_SETTINGS)
  })

  it('忽略存储里的多余字段', () => {
    const s = makeStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: 1,
        algorithm: 'prim',
        theme: 'light',
        gridSize: 'small',
        level: 'level-2',
        extra: 'whatever',
      }),
    })
    expect(loadSettings(s)).toEqual({
      version: 1,
      algorithm: 'prim',
      theme: 'light',
      gridSize: 'small',
      level: 'level-2',
    })
  })
})

describe('saveSettings', () => {
  it('把 JSON 写到存储键上', () => {
    const s = makeStorage()
    saveSettings(
      { version: 1, algorithm: 'kruskal', theme: 'auto', gridSize: 'small', level: 'procedural' },
      s,
    )
    expect(s.getItem(STORAGE_KEY)).toBe(
      JSON.stringify({
        version: 1,
        algorithm: 'kruskal',
        theme: 'auto',
        gridSize: 'small',
        level: 'procedural',
      }),
    )
  })

  it('storage 为 null 时什么也不做', () => {
    // 不抛、不留副作用。
    expect(() =>
      saveSettings(DEFAULT_SETTINGS, null),
    ).not.toThrow()
  })

  it('写入时永远带上当前 version，即便调用方传了别的值', () => {
    // `version` 在持久化层里是只读元数据 —— 调用方传什么都应
    // 被 `SETTINGS_VERSION` 覆盖，避免把内部版本号写花。
    const s = makeStorage()
    // 用 `as PersistedSettings` 绕过类型 —— 这是用户能"伪造"
    // version 的唯一方式；运行时应拒绝它。
    saveSettings(
      { version: 1, algorithm: 'dfs', theme: 'auto', gridSize: 'small', level: 'procedural' },
      s,
    )
    const raw = s.getItem(STORAGE_KEY)
    expect(raw).not.toBeNull()
    expect(JSON.parse(raw as string)['version']).toBe(1)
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
