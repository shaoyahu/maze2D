/**
 * User-tunable settings — algorithm, theme, grid size.
 *
 * Persisted to `localStorage` under the key `maze2d:settings` so
 * the player's preferences survive a reload. The persistence
 * layer is intentionally simple: `loadSettings` reads + validates
 * on init, `saveSettings` writes on every change. This keeps the
 * store fully synchronous (no `useEffect` race) and easy to test.
 *
 * Persistence lives here rather than in the Zustand store so the
 * store stays a thin React-subscription wrapper and we can
 * exercise the load/save code in isolation.
 */
import type { AlgoId } from '../../game/types'
import type { LevelId } from '../../game/levels'

export type Theme = 'auto' | 'light' | 'dark'
export type GridSizeId = 'small' | 'medium' | 'large'

export interface PersistedSettings {
  algorithm: AlgoId
  theme: Theme
  gridSize: GridSizeId
  level: LevelId
}

export const DEFAULT_SETTINGS: PersistedSettings = {
  algorithm: 'dfs',
  theme: 'auto',
  gridSize: 'medium',
  level: 'procedural',
}

export const STORAGE_KEY = 'maze2d:settings'

const ALGO_IDS: readonly AlgoId[] = ['dfs', 'prim', 'kruskal', 'wilson']
const THEMES: readonly Theme[] = ['auto', 'light', 'dark']
const GRID_IDS: readonly GridSizeId[] = ['small', 'medium', 'large']
const LEVEL_IDS: readonly LevelId[] = [
  'procedural',
  'endless',
  'level-1',
  'level-2',
  'level-3',
]

/** Lookup from GridSizeId to actual side length. */
export const GRID_SIZES: Readonly<Record<GridSizeId, number>> = {
  small: 15,
  medium: 30,
  large: 50,
}

function isString(x: unknown): x is string {
  return typeof x === 'string'
}

export function isValidSettings(x: unknown): x is PersistedSettings {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  return (
    isString(o['algorithm']) &&
    (ALGO_IDS as readonly string[]).includes(o['algorithm'] as string) &&
    isString(o['theme']) &&
    (THEMES as readonly string[]).includes(o['theme'] as string) &&
    isString(o['gridSize']) &&
    (GRID_IDS as readonly string[]).includes(o['gridSize'] as string) &&
    isString(o['level']) &&
    (LEVEL_IDS as readonly string[]).includes(o['level'] as string)
  )
}

export function loadSettings(storage?: Storage | null): PersistedSettings {
  const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  if (!s) return { ...DEFAULT_SETTINGS }
  try {
    const raw = s.getItem(STORAGE_KEY)
    if (raw === null) return { ...DEFAULT_SETTINGS }
    const parsed: unknown = JSON.parse(raw)
    if (!isValidSettings(parsed)) return { ...DEFAULT_SETTINGS }
    // Project to the known fields so extra / unknown keys in the
    // payload don't leak into the runtime store.
    return {
      algorithm: parsed.algorithm,
      theme: parsed.theme,
      gridSize: parsed.gridSize,
      level: parsed.level,
    }
  } catch {
    // Malformed JSON or storage exception — fall back to defaults.
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(s: PersistedSettings, storage?: Storage | null): void {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  if (!target) return
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(s))
  } catch {
    // Quota exceeded or storage disabled (private mode). The UI
    // still works; only persistence is lost.
  }
}
