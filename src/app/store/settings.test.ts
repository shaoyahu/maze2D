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

/** A fake storage that mimics the Storage interface. */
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
  it('accepts a valid settings object', () => {
    expect(
      isValidSettings({
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
      }),
    ).toBe(true)
  })

  it('rejects an unknown algorithm', () => {
    expect(
      isValidSettings({
        algorithm: 'magic',
        theme: 'auto',
        gridSize: 'medium',
        level: 'procedural',
      }),
    ).toBe(false)
  })

  it('rejects an unknown theme', () => {
    expect(
      isValidSettings({
        algorithm: 'dfs',
        theme: 'pink',
        gridSize: 'medium',
        level: 'procedural',
      }),
    ).toBe(false)
  })

  it('rejects an unknown grid size', () => {
    expect(
      isValidSettings({
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'huge',
        level: 'procedural',
      }),
    ).toBe(false)
  })

  it('rejects an unknown level', () => {
    expect(
      isValidSettings({
        algorithm: 'dfs',
        theme: 'auto',
        gridSize: 'medium',
        level: 'level-99',
      }),
    ).toBe(false)
  })

  it('rejects null / non-objects', () => {
    expect(isValidSettings(null)).toBe(false)
    expect(isValidSettings('dfs')).toBe(false)
    expect(isValidSettings(42)).toBe(false)
  })

  it('rejects objects missing a field', () => {
    expect(
      isValidSettings({ algorithm: 'dfs', theme: 'auto', gridSize: 'medium' }),
    ).toBe(false)
  })
})

describe('loadSettings', () => {
  it('returns defaults when storage is empty', () => {
    expect(loadSettings(makeStorage())).toEqual(DEFAULT_SETTINGS)
  })

  it('returns defaults when storage is null', () => {
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS)
  })

  it('round-trips through saveSettings + loadSettings', () => {
    const s = makeStorage()
    const written: PersistedSettings = {
      algorithm: 'wilson',
      theme: 'dark',
      gridSize: 'large',
      level: 'endless',
    }
    saveSettings(written, s)
    expect(loadSettings(s)).toEqual(written)
  })

  it('falls back to defaults on malformed JSON', () => {
    const s = makeStorage({ [STORAGE_KEY]: '{not json' })
    expect(loadSettings(s)).toEqual(DEFAULT_SETTINGS)
  })

  it('falls back to defaults on invalid shape', () => {
    const s = makeStorage({ [STORAGE_KEY]: JSON.stringify({ algorithm: 'magic' }) })
    expect(loadSettings(s)).toEqual(DEFAULT_SETTINGS)
  })

  it('ignores extra fields in storage', () => {
    const s = makeStorage({
      [STORAGE_KEY]: JSON.stringify({
        algorithm: 'prim',
        theme: 'light',
        gridSize: 'small',
        level: 'level-2',
        extra: 'whatever',
      }),
    })
    expect(loadSettings(s)).toEqual({
      algorithm: 'prim',
      theme: 'light',
      gridSize: 'small',
      level: 'level-2',
    })
  })
})

describe('saveSettings', () => {
  it('writes JSON to the storage key', () => {
    const s = makeStorage()
    saveSettings(
      { algorithm: 'kruskal', theme: 'auto', gridSize: 'small', level: 'procedural' },
      s,
    )
    expect(s.getItem(STORAGE_KEY)).toBe(
      JSON.stringify({
        algorithm: 'kruskal',
        theme: 'auto',
        gridSize: 'small',
        level: 'procedural',
      }),
    )
  })

  it('does nothing when storage is null', () => {
    // No throw, no side effect.
    expect(() =>
      saveSettings(DEFAULT_SETTINGS, null),
    ).not.toThrow()
  })
})

describe('GRID_SIZES', () => {
  it('exposes a positive integer for every grid size id', () => {
    for (const id of Object.keys(GRID_SIZES) as Array<keyof typeof GRID_SIZES>) {
      const n = GRID_SIZES[id]
      expect(Number.isInteger(n)).toBe(true)
      expect(n).toBeGreaterThan(0)
    }
  })

  it('orders the sizes small < medium < large', () => {
    expect(GRID_SIZES.small).toBeLessThan(GRID_SIZES.medium)
    expect(GRID_SIZES.medium).toBeLessThan(GRID_SIZES.large)
  })
})
