/**
 * 持久化设置外层的 Zustand 包装。
 *
 * store 在创建时（同步地，通过 `loadSettings`）从 localStorage
 * 读，每次 setter 又写回去。持久化层在 `settings.test.ts` 里
 * 完整测过；本文件只是薄薄的 React 订阅适配器。
 */
import { create } from 'zustand'
import type { AlgoId } from '@game/types'
import type { LevelId } from '@game/levels'
import {
  GRID_SIZES,
  SETTINGS_VERSION,
  loadSettings,
  saveSettings,
  type GridSizeId,
  type MoveMode,
  type PersistedSettings,
  type Theme,
} from './settings'

export interface SettingsStore {
  algorithm: AlgoId
  theme: Theme
  gridSize: GridSizeId
  level: LevelId
  moveMode: MoveMode
  setAlgorithm: (a: AlgoId) => void
  setTheme: (t: Theme) => void
  setGridSize: (g: GridSizeId) => void
  setLevel: (l: LevelId) => void
  setMoveMode: (m: MoveMode) => void
}

// `version` 是持久化层内部元数据 —— 运行时 store 不应暴露它，
// 所以这里显式挑选字段、不直接 `...loadSettings()`。
const loaded = loadSettings()
const initial = {
  algorithm: loaded.algorithm,
  theme: loaded.theme,
  gridSize: loaded.gridSize,
  level: loaded.level,
  moveMode: loaded.moveMode,
}

/** 把运行时 store 形态映射回 `PersistedSettings`，注入 `version`。 */
function toPersisted(s: SettingsStore): PersistedSettings {
  return {
    version: SETTINGS_VERSION,
    algorithm: s.algorithm,
    theme: s.theme,
    gridSize: s.gridSize,
    level: s.level,
    moveMode: s.moveMode,
  }
}

export const useSettings = create<SettingsStore>((set, get) => ({
  ...initial,
  setAlgorithm: (algorithm) => {
    set({ algorithm })
    saveSettings(toPersisted(get()))
  },
  setTheme: (theme) => {
    set({ theme })
    saveSettings(toPersisted(get()))
  },
  setGridSize: (gridSize) => {
    set({ gridSize })
    saveSettings(toPersisted(get()))
  },
  setLevel: (level) => {
    set({ level })
    saveSettings(toPersisted(get()))
  },
  setMoveMode: (moveMode) => {
    set({ moveMode })
    saveSettings(toPersisted(get()))
  },
}))

export { GRID_SIZES }
