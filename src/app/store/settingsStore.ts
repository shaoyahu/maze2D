/**
 * Zustand wrapper around the persisted settings.
 *
 * The store reads from localStorage on creation (synchronously,
 * via `loadSettings`) and writes back on every setter. The
 * persistence layer is fully tested in `settings.test.ts`; this
 * file is a thin React-subscription adapter.
 */
import { create } from 'zustand'
import type { AlgoId } from '../../game/types'
import type { LevelId } from '../../game/levels'
import {
  GRID_SIZES,
  loadSettings,
  saveSettings,
  type GridSizeId,
  type Theme,
} from './settings'

export interface SettingsStore {
  algorithm: AlgoId
  theme: Theme
  gridSize: GridSizeId
  level: LevelId
  setAlgorithm: (a: AlgoId) => void
  setTheme: (t: Theme) => void
  setGridSize: (g: GridSizeId) => void
  setLevel: (l: LevelId) => void
}

const initial = loadSettings()

export const useSettings = create<SettingsStore>((set, get) => ({
  ...initial,
  setAlgorithm: (algorithm) => {
    set({ algorithm })
    saveSettings({ ...get(), algorithm })
  },
  setTheme: (theme) => {
    set({ theme })
    saveSettings({ ...get(), theme })
  },
  setGridSize: (gridSize) => {
    set({ gridSize })
    saveSettings({ ...get(), gridSize })
  },
  setLevel: (level) => {
    set({ level })
    saveSettings({ ...get(), level })
  },
}))

export { GRID_SIZES }
