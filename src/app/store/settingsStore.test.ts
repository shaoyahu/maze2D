/**
 * `useSettings` Zustand store 包装的 setMoveMode 副作用测试。
 *
 * `setMoveMode` 必须写 localStorage,这样玩家下次开页面时偏好
 * 还在。这是 v2 schema (`PersistedSettings.moveMode`) 引入时新增
 * 的契约 —— 如果将来有人重构时把它做成"只 set 不 save",本地
 * 测试会立刻发现。
 *
 * 注意:jsdom 25 + Node 25 下 `globalThis.localStorage` 在没有
 * `--localstorage-file` 有效路径时方法不可用,所以用
 * `vi.stubGlobal` 注入一个内存 Storage 替身。这样既验证
 * `setMoveMode` 真的调用了 setItem,又验证它把内容写到了
 * 正确的 key。
 */
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { useSettings } from './settingsStore'
import { STORAGE_KEY, SETTINGS_VERSION } from './settings'

// 仿照 settings.test.ts 里的 `makeStorage`:键值对 map 的最小
// Storage 接口实现,够 saveSettings/loadSettings 用。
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

describe('useSettings.setMoveMode localStorage 副作用', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', makeStorage())
    // 复位 store 内存态
    useSettings.setState({ moveMode: 'joystick' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('setMoveMode(joystick) 写 localStorage + version=2 + moveMode=joystick', () => {
    useSettings.getState().setMoveMode('joystick')

    const raw = localStorage.getItem(STORAGE_KEY)
    expect(raw).toBeTruthy()
    const parsed = JSON.parse(raw as string) as Record<string, unknown>
    expect(parsed['version']).toBe(SETTINGS_VERSION)
    expect(parsed['moveMode']).toBe('joystick')
  })

  it('setMoveMode(keys) 写 localStorage + moveMode=keys', () => {
    useSettings.getState().setMoveMode('keys')
    const raw = localStorage.getItem(STORAGE_KEY)
    expect(raw).toBeTruthy()
    const parsed = JSON.parse(raw as string) as Record<string, unknown>
    expect(parsed['version']).toBe(SETTINGS_VERSION)
    expect(parsed['moveMode']).toBe('keys')
  })

  it('setMoveMode 翻转后 store 内存态也同步', () => {
    expect(useSettings.getState().moveMode).toBe('joystick')
    useSettings.getState().setMoveMode('keys')
    expect(useSettings.getState().moveMode).toBe('keys')
    useSettings.getState().setMoveMode('joystick')
    expect(useSettings.getState().moveMode).toBe('joystick')
  })
})
