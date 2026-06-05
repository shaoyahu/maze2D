/**
 * 用户可调设置 —— 算法、主题、网格尺寸、关卡、移动方式。
 *
 * 持久化到 `localStorage` 的 `maze2d:settings` 键下,这样玩家
 * 的偏好可以跨刷新保留。持久化层刻意保持简单:`loadSettings`
 * 在初始化时读 + 校验,`saveSettings` 每次变更时写入。这让 store
 * 始终是同步的(没有 `useEffect` 竞态),也容易测试。
 *
 * 持久化放在这里而不是 Zustand store 里,是为了 store 保持一个
 * 薄薄的 React 订阅适配器,让 load/save 代码可以独立跑测试。
 */
import type { AlgoId } from '@game/types'
import type { LevelId } from '@game/levels'

export type Theme = 'auto' | 'light' | 'dark'
export type GridSizeId = 'small' | 'medium' | 'large'
/** 移动端玩家的输入控件。`joystick` = 虚拟摇杆,`keys` = 上下左右 4 键(D-pad 风格)。 */
export type MoveMode = 'joystick' | 'keys'

export interface PersistedSettings {
  /** 持久化 schema 版本号。改 schema 时必须 bump;旧版本的负载
   * 在 `loadSettings` 里会被识别为不兼容、回落默认值。 */
  version: 2
  algorithm: AlgoId
  theme: Theme
  gridSize: GridSizeId
  level: LevelId
  moveMode: MoveMode
}

export const DEFAULT_SETTINGS: PersistedSettings = {
  version: 2,
  algorithm: 'dfs',
  theme: 'auto',
  gridSize: 'medium',
  level: 'procedural',
  moveMode: 'joystick',
}

export const STORAGE_KEY = 'maze2d:settings'

/** 当前 schema 版本。每次改 `PersistedSettings` 字段必须 +1。 */
export const SETTINGS_VERSION = 2 as const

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
const MOVE_MODES: readonly MoveMode[] = ['joystick', 'keys']

/** 从 GridSizeId 映射到实际的边长。 */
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
  // version 必须匹配当前 schema:缺字段、或字段名变了、
  // 或数值不对,都视为不兼容。
  if (o['version'] !== SETTINGS_VERSION) return false
  return (
    isString(o['algorithm']) &&
    (ALGO_IDS as readonly string[]).includes(o['algorithm'] as string) &&
    isString(o['theme']) &&
    (THEMES as readonly string[]).includes(o['theme'] as string) &&
    isString(o['gridSize']) &&
    (GRID_IDS as readonly string[]).includes(o['gridSize'] as string) &&
    isString(o['level']) &&
    (LEVEL_IDS as readonly string[]).includes(o['level'] as string) &&
    isString(o['moveMode']) &&
    (MOVE_MODES as readonly string[]).includes(o['moveMode'] as string)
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
    // 投影到已知字段,避免 payload 里多余的 / 未知的 key 漏进
    // 运行时 store。
    return {
      version: SETTINGS_VERSION,
      algorithm: parsed.algorithm,
      theme: parsed.theme,
      gridSize: parsed.gridSize,
      level: parsed.level,
      moveMode: parsed.moveMode,
    }
  } catch {
    // JSON 畸形或存储异常 —— 回落默认值。
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(s: PersistedSettings, storage?: Storage | null): void {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
  if (!target) return
  try {
    // 写入时永远带上 `version`,方便将来按版本迁移。
    target.setItem(STORAGE_KEY, JSON.stringify({ ...s, version: SETTINGS_VERSION }))
  } catch {
    // 配额超限或存储被禁用(隐私模式)。UI 照常工作;只是丢
    // 掉了持久化。
  }
}
