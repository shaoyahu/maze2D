# Mobile 移动方式切换 (摇杆 / 4 键) 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在移动端 HUD 增加一个图标按钮,允许玩家在"虚拟摇杆"和"上下左右 4 键"两种移动方式间切换,偏好跨刷新保留;桌面端键盘输入不受影响。

**Architecture:** 新建 `MovePad` 通用组件取代 `Joystick`,内部根据 `moveMode` 渲染摇杆或 D-pad;新增 `dpadInput.ts` 与 `joystickInput.ts` 对称;`PersistedSettings` schema 从 v1 升到 v2 加 `moveMode` 字段。

**Tech Stack:** React 19 + TypeScript + Zustand + Vitest + jsdom + @testing-library/react

**Spec:** `docs/superpowers/specs/2026-06-05-mobile-move-mode-design.md`

---

## 注意事项(给执行人)

- **本项目硬约束**:`src/game/` 不准 import React / DOM / Canvas。`src/input/*` 和 `src/render/*` 不受此约束。
- **路径别名**:`@game/*` 指向 `src/game/*`(见 `vite.config.ts` 与 `tsconfig.json`)。
- **测试运行**:`npm test` 走 vitest 单次;`npm run test:watch` 走 watch 模式。setup file 已配 jsdom + jest-dom 匹配器。
- **TDD 流程**严格 5 步:写测试 → 跑测试确认失败 → 写实现 → 跑测试确认通过 → commit。
- **commit 信息**:沿用 `feat:` / `refactor:` / `fix:` / `chore:` 格式(scope 用 `input` / `render` / `store` / `app`)。
- **本计划有 11 个 Task**,全程一次 PR 提交(渲染层 + 输入层 + 设置层一起改,内核零侵入,见 spec Migration 节)。

---

## Task 1: settings.ts schema 升 v2 加 moveMode

**Files:**
- Modify: `src/app/store/settings.ts`
- Modify: `src/app/store/settings.test.ts`

- [ ] **Step 1: 写失败测试**

在 `src/app/store/settings.test.ts` 末尾(最后一个 `describe` 块之后)追加以下测试块(请直接复制粘贴到文件末尾):

```ts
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
```

> 现有的 v1 测试(`isValidSettings 接受 v1`,`loadSettings 喂 v1 ... 回落`)在 schema 升 v2 后**会变红**——这是预期,这些旧测试在升 schema 时一次性删除(见 Step 3)。

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/app/store/settings.test.ts`
Expected: 新增的 v2 测试 FAIL(`SETTINGS_VERSION` 还没到 2,`isValidSettings` 不认 `moveMode`)。同时,旧 v1 测试中的"接受 v1"会 PASS(旧实现),"拒绝未知 algorithm"等也 PASS——所以是部分红,不是全红,这正常。

- [ ] **Step 3: 改 settings.ts**

完整重写 `src/app/store/settings.ts`(以下为替换后内容):

```ts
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
```

**同时**:删除 `src/app/store/settings.test.ts` 中**所有依赖 v1 字段的旧测试用例**。具体来说,删除:

- 旧 `describe('isValidSettings', ...)` 块下所有 v1 喂入的测试
- 旧 `describe('loadSettings', ...)` 块下所有 v1 喂入或无 version 的测试
- 旧 `describe('saveSettings', ...)` 块下所有 v1 喂入的测试

> 说明:旧测试覆盖的功能(类型守卫、Storage 异常路径、投影、写入)在 v2 schema 下**完全等价**。直接改写是重复劳动,本计划只保留**针对 v2 新行为**的测试即可。

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test -- src/app/store/settings.test.ts`
Expected: 全部 PASS。

- [ ] **Step 5: Commit**

```bash
git add src/app/store/settings.ts src/app/store/settings.test.ts
git commit -m "feat(store): PersistedSettings 加 moveMode 字段，schema 升 v2"
```

---

## Task 2: useSettings 加 moveMode / setMoveMode

**Files:**
- Modify: `src/app/store/settingsStore.ts`

> 注:`settingsStore.ts` 现有测试覆盖(setter + 持久化)很薄,且没有现成 store 测试文件。本 Task 不为它新增单测——save 路径已被 Task 1 的 settings.test.ts 覆盖,setter 的行为与现有 setter(setTheme / setAlgorithm / 等)对称。回归通过 Task 11 的全量 `npm test` 保证。

- [ ] **Step 1: 改 settingsStore.ts**

完整重写 `src/app/store/settingsStore.ts`:

```ts
/**
 * 持久化设置外层的 Zustand 包装。
 *
 * store 在创建时(同步地,通过 `loadSettings`)从 localStorage
 * 读,每次 setter 又写回去。持久化层在 `settings.test.ts` 里
 * 完整测过;本文件只是薄薄的 React 订阅适配器。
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

// `version` 是持久化层内部元数据 —— 运行时 store 不应暴露它,
// 所以这里显式挑选字段、不直接 `...loadSettings()`。
const loaded = loadSettings()
const initial = {
  algorithm: loaded.algorithm,
  theme: loaded.theme,
  gridSize: loaded.gridSize,
  level: loaded.level,
  moveMode: loaded.moveMode,
}

/** 把运行时 store 形态映射回 `PersistedSettings`,注入 `version`。 */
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
```

- [ ] **Step 2: 跑 typecheck 确认不破坏现有调用**

Run: `npm run typecheck`
Expected: 0 错误。

- [ ] **Step 3: Commit**

```bash
git add src/app/store/settingsStore.ts
git commit -m "feat(store): useSettings 加 moveMode / setMoveMode"
```

---

## Task 3: dpadInput.ts — 纯函数 dpadDirection

**Files:**
- Create: `src/input/dpadInput.ts`
- Create: `src/input/dpadInput.test.ts`

- [ ] **Step 1: 写失败测试**

创建 `src/input/dpadInput.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { dpadDirection } from './dpadInput'

describe('dpadDirection', () => {
  it('空集合返回 null', () => {
    expect(dpadDirection(new Set())).toBe(null)
  })

  it('仅 N 按下 → N', () => {
    expect(dpadDirection(new Set(['N']))).toBe('N')
  })

  it('仅 E 按下 → E', () => {
    expect(dpadDirection(new Set(['E']))).toBe('E')
  })

  it('仅 S 按下 → S', () => {
    expect(dpadDirection(new Set(['S']))).toBe('S')
  })

  it('仅 W 按下 → W', () => {
    expect(dpadDirection(new Set(['W']))).toBe('W')
  })

  it('N + E 同按 → N(优先级最高)', () => {
    expect(dpadDirection(new Set(['N', 'E']))).toBe('N')
  })

  it('E + S 同按 → E', () => {
    expect(dpadDirection(new Set(['E', 'S']))).toBe('E')
  })

  it('S + W 同按 → S', () => {
    expect(dpadDirection(new Set(['S', 'W']))).toBe('S')
  })

  it('W + N 同按 → N', () => {
    expect(dpadDirection(new Set(['W', 'N']))).toBe('N')
  })

  it('四个方向全按 → N', () => {
    expect(dpadDirection(new Set(['N', 'E', 'S', 'W']))).toBe('N')
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/input/dpadInput.test.ts`
Expected: FAIL — `Cannot find module './dpadInput' or its declarations`。

- [ ] **Step 3: 写最小实现**

创建 `src/input/dpadInput.ts`(先**只**实现 `dpadDirection` 纯函数,`createDpadInput` 留到 Task 4):

```ts
/**
 * 4 键 (D-pad) 输入源。
 *
 * 与 `joystickInput.ts` 对称,提供:
 *   - `dpadDirection(pressed)` 纯函数:根据当前按下的方向集合
 *     决定应该输出的 `Direction`(多指同按时按固定优先级
 *     `N > E > S > W`)。
 *   - `createDpadInput(el)` DOM 粘合层:把 4 个 `[data-dir]`
 *     按钮的 pointer 事件转成 `InputSource`。
 *
 * 把纯函数与 DOM 粘合层分离,让方向决策逻辑可独立单测。
 */
import type { InputSource } from './inputSource'
import type { Direction } from '@game/types'

const PRIORITY: readonly Direction[] = ['N', 'E', 'S', 'W']

/**
 * 给定当前按下的方向集合,返回应当输出的方向。
 *
 * - `pressed.size === 0` → `null`(无输入)
 * - 1 个:返回该方向
 * - 多个:按 `N > E > S > W` 优先级选第一个出现的
 *
 * 与 `useKeyboardInput` 的 last-pressed 行为不同:4 键没有"按下
 * 顺序"信号(4 个独立按钮的 pointerdown),所以采用确定性
 * 优先级,避免多指同按时方向在两帧之间跳。
 */
export function dpadDirection(pressed: ReadonlySet<Direction>): Direction | null {
  for (const d of PRIORITY) {
    if (pressed.has(d)) return d
  }
  return null
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test -- src/input/dpadInput.test.ts`
Expected: 10/10 PASS。

- [ ] **Step 5: Commit**

```bash
git add src/input/dpadInput.ts src/input/dpadInput.test.ts
git commit -m "feat(input): dpadInput 加纯函数 dpadDirection"
```

---

## Task 4: dpadInput.ts — createDpadInput DOM 粘合

**Files:**
- Modify: `src/input/dpadInput.ts`(在末尾追加)
- Modify: `src/input/dpadInput.test.ts`(在末尾追加)

- [ ] **Step 1: 写失败测试(集成)**

在 `src/input/dpadInput.test.ts` 顶部 import 块改为(把 `createDpadInput` 一起 import):

```ts
import { describe, expect, it } from 'vitest'
import { createDpadInput, dpadDirection } from './dpadInput'
```

并在文件末尾追加:

```ts
/**
 * 构造一个装有 4 个 [data-dir] 按钮的容器 div,
 * 挂到 document.body,返回容器 + 4 个按钮引用 + 触发函数。
 */
function mountDpad() {
  const el = document.createElement('div')
  for (const dir of ['N', 'E', 'S', 'W'] as const) {
    const btn = document.createElement('button')
    btn.setAttribute('data-dir', dir)
    btn.textContent = dir
    el.appendChild(btn)
  }
  document.body.appendChild(el)
  return { el, buttons: el.querySelectorAll<HTMLButtonElement>('button[data-dir]') }
}

function firePointer(
  target: EventTarget,
  type: 'pointerdown' | 'pointerup' | 'pointercancel' | 'pointerleave',
) {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1 }))
}

describe('createDpadInput', () => {
  it('pointerdown 后 read() 返回对应方向', () => {
    const { el, buttons } = mountDpad()
    const src = createDpadInput(el)
    firePointer(buttons[0]!, 'pointerdown') // N
    expect(src.read()).toBe('N')
    src.destroy()
    el.remove()
  })

  it('pointerup 后 read() 返回 null', () => {
    const { el, buttons } = mountDpad()
    const src = createDpadInput(el)
    firePointer(buttons[0]!, 'pointerdown')
    expect(src.read()).toBe('N')
    firePointer(buttons[0]!, 'pointerup')
    expect(src.read()).toBe(null)
    src.destroy()
    el.remove()
  })

  it('多键同按时 read() 按优先级返回 N;松开 N 后返回 E', () => {
    const { el, buttons } = mountDpad()
    const src = createDpadInput(el)
    firePointer(buttons[0]!, 'pointerdown') // N
    firePointer(buttons[1]!, 'pointerdown') // E
    expect(src.read()).toBe('N')
    firePointer(buttons[0]!, 'pointerup') // 松开 N
    expect(src.read()).toBe('E')
    src.destroy()
    el.remove()
  })

  it('pointercancel 也会从 pressed 集合中删除', () => {
    const { el, buttons } = mountDpad()
    const src = createDpadInput(el)
    firePointer(buttons[0]!, 'pointerdown')
    expect(src.read()).toBe('N')
    firePointer(buttons[0]!, 'pointercancel')
    expect(src.read()).toBe(null)
    src.destroy()
    el.remove()
  })

  it('destroy 之后 pointerdown 不再更新 read()', () => {
    const { el, buttons } = mountDpad()
    const src = createDpadInput(el)
    src.destroy()
    firePointer(buttons[0]!, 'pointerdown')
    expect(src.read()).toBe(null)
    el.remove()
  })

  it('多次 destroy 安全', () => {
    const { el } = mountDpad()
    const src = createDpadInput(el)
    src.destroy()
    expect(() => src.destroy()).not.toThrow()
    el.remove()
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/input/dpadInput.test.ts`
Expected: 新增的 6 个集成测试 FAIL — `createDpadInput is not a function`。

- [ ] **Step 3: 扩展 dpadInput.ts 实现 createDpadInput**

在 `src/input/dpadInput.ts` 末尾(`dpadDirection` 之后)追加:

```ts

const DIR_ATTR = 'data-dir'

function isDirection(x: string): x is Direction {
  return x === 'N' || x === 'E' || x === 'S' || x === 'W'
}

/**
 * 构造一个 D-pad `InputSource`,从 `el` 内部的 4 个 `[data-dir]`
 * 按钮读取输入。
 *
 * - 监听 `el` 内部所有 `[data-dir]` 子元素的 `pointerdown` /
 *   `pointerup` / `pointercancel` / `pointerleave` 事件(用
 *   委托减少监听器数量)
 * - 内部维护 `pressed: Set<Direction>`;`read()` 通过
 *   `dpadDirection(pressed)` 算出方向
 * - `destroy()` 移除委托监听器、清空 `pressed`
 */
export function createDpadInput(el: HTMLElement): InputSource {
  const pressed = new Set<Direction>()

  const onDown = (e: Event): void => {
    const t = e.target as HTMLElement | null
    const dir = t?.getAttribute(DIR_ATTR) ?? null
    if (dir && isDirection(dir)) pressed.add(dir)
  }
  const onUp = (e: Event): void => {
    const t = e.target as HTMLElement | null
    const dir = t?.getAttribute(DIR_ATTR) ?? null
    if (dir && isDirection(dir)) pressed.delete(dir)
  }

  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onUp)
  el.addEventListener('pointerleave', onUp)

  const source: InputSource = {
    read(): Direction | null {
      return dpadDirection(pressed)
    },
    destroy(): void {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('pointerleave', onUp)
      pressed.clear()
    },
  }
  return source
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test -- src/input/dpadInput.test.ts`
Expected: 16/16 PASS(10 纯函数 + 6 集成)。

- [ ] **Step 5: Commit**

```bash
git add src/input/dpadInput.ts src/input/dpadInput.test.ts
git commit -m "feat(input): createDpadInput — 4 键 DOM 粘合层"
```

---

## Task 5: MovePad.tsx — 摇杆模式基础结构

**Files:**
- Create: `src/render/MovePad.tsx`
- Create: `src/render/MovePad.test.tsx`

- [ ] **Step 1: 写失败测试**

创建 `src/render/MovePad.test.tsx`:

```tsx
import { describe, expect, it, vi, afterEach } from 'vitest'
import { createRef } from 'react'
import { render } from '@testing-library/react'
import { MovePad, type MovePadHandle } from './MovePad'

describe('MovePad (摇杆模式)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('初次挂载(mode=joystick)后 ref.current.input 非 null', () => {
    const ref = createRef<MovePadHandle>()
    render(<MovePad ref={ref} mode="joystick" />)
    expect(ref.current).not.toBeNull()
    expect(ref.current?.input).not.toBeNull()
  })

  it('在没触摸时 read() 返回 null', () => {
    const ref = createRef<MovePadHandle>()
    render(<MovePad ref={ref} mode="joystick" />)
    expect(ref.current?.input?.read()).toBe(null)
  })

  it('摇杆模式渲染了 .move-pad-knob 节点', () => {
    const { container } = render(<MovePad mode="joystick" />)
    expect(container.querySelector('.move-pad-knob')).not.toBeNull()
  })

  it('摇杆模式不渲染任何 [data-dir] 按钮', () => {
    const { container } = render(<MovePad mode="joystick" />)
    expect(container.querySelectorAll('[data-dir]').length).toBe(0)
  })

  it('unmount 时 destroy 被调', () => {
    const ref = createRef<MovePadHandle>()
    const { unmount } = render(<MovePad ref={ref} mode="joystick" />)
    const input = ref.current?.input
    const spy = vi.spyOn(input!, 'destroy')
    unmount()
    expect(spy).toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/render/MovePad.test.tsx`
Expected: FAIL — `Cannot find module './MovePad'`。

- [ ] **Step 3: 写 MovePad 摇杆模式实现**

创建 `src/render/MovePad.tsx`:

```tsx
/**
 * 通用移动控件容器。
 *
 * 根据 `mode` 在两种形态间切换:
 *   - `joystick`:圆形底座 + 中心 knob(原 `Joystick.tsx` 的功能)
 *   - `keys`:3×3 网格 + 4 个方向按钮(D-pad 风格)
 *
 * 两种形态共享同一个左下角 fixed 定位的容器(120×120),挂载
 * 不同的 `InputSource` 到 `inputRef.current`。`App` 端通过
 * `ref.current.input` 拿到当前 source,与 `JoystickHandle` 接口
 * 兼容,无需分支处理。
 *
 * 切换 `mode` 时,effect 会先 `destroy()` 旧 source、再创建新的
 * —— 这与 commit `e0612fe` 让 `getInput` 闭包每帧重读 ref 的
 * 改动协同,game loop 不会因为 `input` 短暂为 `null` 而冻结。
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import type { InputSource } from '../input/inputSource'
import { createJoystickInput } from '../input/joystickInput'
import { createDpadInput } from '../input/dpadInput'
import type { MoveMode } from '../app/store/settings'
import './MovePad.css'

export interface MovePadHandle {
  /** 驱动这个 MovePad 的 `InputSource`;挂载前 / 切换瞬间为 `null`。 */
  readonly input: InputSource | null
}

export interface MovePadProps {
  mode: MoveMode
}

export const MovePad = forwardRef<MovePadHandle, MovePadProps>(function MovePad(
  { mode },
  ref,
) {
  const baseRef = useRef<HTMLDivElement | null>(null)
  const knobRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<InputSource | null>(null)

  useImperativeHandle(
    ref,
    () => ({
      get input() {
        return inputRef.current
      },
    }),
    [],
  )

  useEffect(() => {
    const base = baseRef.current
    if (!base) return
    let src: InputSource | null = null

    if (mode === 'joystick') {
      const knob = knobRef.current
      if (!knob) return
      const radius = (): number => base.offsetWidth / 2
      src = createJoystickInput(base, undefined, {
        onMove(dx, dy) {
          const r = radius()
          // dy 为正代表北;CSS Y 正向是南,所以翻一下。
          knob.style.transform = `translate(${dx * r}px, ${-dy * r}px)`
        },
      })
    } else {
      // mode === 'keys'
      src = createDpadInput(base)
    }

    inputRef.current = src
    return () => {
      src?.destroy()
      inputRef.current = null
    }
  }, [mode])

  return (
    <div className="move-pad" ref={baseRef} aria-label="移动控件">
      {mode === 'joystick' ? (
        <div className="move-pad-knob" ref={knobRef} />
      ) : (
        <>
          <button
            className="move-pad-key move-pad-key--n"
            data-dir="N"
            type="button"
            aria-label="上"
          >
            ↑
          </button>
          <button
            className="move-pad-key move-pad-key--e"
            data-dir="E"
            type="button"
            aria-label="右"
          >
            →
          </button>
          <button
            className="move-pad-key move-pad-key--s"
            data-dir="S"
            type="button"
            aria-label="下"
          >
            ↓
          </button>
          <button
            className="move-pad-key move-pad-key--w"
            data-dir="W"
            type="button"
            aria-label="左"
          >
            ←
          </button>
        </>
      )}
    </div>
  )
})
```

> 关于 `createJoystickInput` 的签名:`joystickInput.ts` 中定义是
> `createJoystickInput(el, config?, callbacks?)`。`config` 默认是
> `DEFAULT_JOYSTICK_CONFIG`,所以这里传 `undefined` 让它走默认。

- [ ] **Step 4: 跑测试确认通过(注意:CSS 还没写,样式不要紧)**

Run: `npm test -- src/render/MovePad.test.tsx`
Expected: 5/5 PASS(虽然 `.move-pad-knob` 没有 CSS 样式,但测试只查 DOM 节点存在)。

- [ ] **Step 5: Commit**

```bash
git add src/render/MovePad.tsx src/render/MovePad.test.tsx
git commit -m "feat(render): MovePad 摇杆模式基础结构"
```

---

## Task 6: MovePad.tsx — 4 键模式

**Files:**
- Modify: `src/render/MovePad.test.tsx`(在末尾追加)

> 4 键 JSX 已在 Task 5 写好。本 Task 只补测试覆盖。

- [ ] **Step 1: 写失败测试**

在 `src/render/MovePad.test.tsx` 末尾追加(在最后一个 `describe` 块外另起 `describe`):

```tsx
describe('MovePad (4 键模式)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('初次挂载(mode=keys)后 ref.current.input 非 null', () => {
    const ref = createRef<MovePadHandle>()
    render(<MovePad ref={ref} mode="keys" />)
    expect(ref.current?.input).not.toBeNull()
  })

  it('在没按键时 read() 返回 null', () => {
    const ref = createRef<MovePadHandle>()
    render(<MovePad ref={ref} mode="keys" />)
    expect(ref.current?.input?.read()).toBe(null)
  })

  it('渲染了 4 个 [data-dir] 按钮', () => {
    const { container } = render(<MovePad mode="keys" />)
    const dirs = container.querySelectorAll('[data-dir]')
    expect(dirs.length).toBe(4)
    const values = Array.from(dirs).map((el) => el.getAttribute('data-dir')).sort()
    expect(values).toEqual(['E', 'N', 'S', 'W'])
  })

  it('不渲染 .move-pad-knob', () => {
    const { container } = render(<MovePad mode="keys" />)
    expect(container.querySelector('.move-pad-knob')).toBeNull()
  })

  it('触发 [data-dir="N"] 的 pointerdown 后 read() 返回 N', () => {
    const ref = createRef<MovePadHandle>()
    const { container } = render(<MovePad ref={ref} mode="keys" />)
    const btnN = container.querySelector<HTMLButtonElement>('[data-dir="N"]')!
    btnN.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }))
    expect(ref.current?.input?.read()).toBe('N')
  })

  it('unmount 时 destroy 被调', () => {
    const ref = createRef<MovePadHandle>()
    const { unmount } = render(<MovePad ref={ref} mode="keys" />)
    const input = ref.current?.input
    const spy = vi.spyOn(input!, 'destroy')
    unmount()
    expect(spy).toHaveBeenCalled()
  })
})

describe('MovePad (模式切换)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('joystick → keys:旧 input 被 destroy,新 input 非 null', () => {
    const ref = createRef<MovePadHandle>()
    const { rerender } = render(<MovePad ref={ref} mode="joystick" />)
    const oldInput = ref.current?.input!
    const destroySpy = vi.spyOn(oldInput, 'destroy')
    rerender(<MovePad ref={ref} mode="keys" />)
    expect(destroySpy).toHaveBeenCalled()
    expect(ref.current?.input).not.toBeNull()
    expect(ref.current?.input).not.toBe(oldInput)
  })

  it('keys → joystick:旧 input 被 destroy,新 input 非 null', () => {
    const ref = createRef<MovePadHandle>()
    const { rerender } = render(<MovePad ref={ref} mode="keys" />)
    const oldInput = ref.current?.input!
    const destroySpy = vi.spyOn(oldInput, 'destroy')
    rerender(<MovePad ref={ref} mode="joystick" />)
    expect(destroySpy).toHaveBeenCalled()
    expect(ref.current?.input).not.toBe(oldInput)
  })
})
```

- [ ] **Step 2: 跑测试**

Run: `npm test -- src/render/MovePad.test.tsx`
Expected: 13/13 PASS(5 摇杆 + 6 4 键 + 2 切换)。JSX 已在 Task 5 完成,新测试直接通过。

- [ ] **Step 3: 不需要改实现**

> 如果 Step 2 全部通过,本步是 no-op,直接到 Step 4。
> 如果有 FAIL,检查 JSX 渲染逻辑和 effect 依赖 `[mode]` 是否正确。

- [ ] **Step 4: 跑全 MovePad 测试 + typecheck**

Run:
```bash
npm test -- src/render/MovePad.test.tsx
npm run typecheck
```
Expected: 13/13 PASS;typecheck 0 错误。

- [ ] **Step 5: Commit**

```bash
git add src/render/MovePad.test.tsx
git commit -m "test(render): MovePad 4 键模式 + 模式切换覆盖"
```

---

## Task 7: MovePad.css 样式

**Files:**
- Create: `src/render/MovePad.css`

> 视觉类 CSS,不写单测。在 Playwright e2e 里 smoke 一次即可(Task 11)。

- [ ] **Step 1: 写 CSS**

创建 `src/render/MovePad.css`:

```css
/*
 * 通用移动控件容器(摇杆形态 + D-pad 形态共享).
 *
 * 底座是一个锚在画布区域左下角的固定大小圆 / 方。继承原
 * `Joystick.css` 的 safe-area + 颜色变量,断点 (768/769px) 与
 * `useViewportMode.ts` 保持一致 —— 改时两边同步。
 */
.move-pad {
  position: fixed;
  left: max(16px, env(safe-area-inset-left, 16px));
  bottom: max(16px, env(safe-area-inset-bottom, 16px));
  width: 120px;
  height: 120px;
  background: var(--joystick-base, rgba(255, 255, 255, 0.08));
  border: 1px solid var(--joystick-border, rgba(255, 255, 255, 0.15));
  border-radius: 50%;
  touch-action: none; /* 让 pointer 事件原样穿透 */
  user-select: none;
  -webkit-user-select: none;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
  z-index: 10;
}

/* 桌面端 (≥ 769px) 整体隐藏 —— 桌面端用键盘,与原 Joystick
 * 契约一致。breakpoint 跟 useViewportMode.ts 共享。 */
@media (min-width: 769px) {
  .move-pad {
    display: none;
  }
}

/* ---------- 摇杆形态 ---------- */

.move-pad-knob {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 48px;
  height: 48px;
  margin: -24px 0 0 -24px;
  border-radius: 50%;
  background: var(--joystick-knob, rgba(255, 255, 255, 0.35));
  border: 1px solid var(--joystick-knob-border, rgba(255, 255, 255, 0.5));
  pointer-events: none; /* 触摸面由底座持有 */
  will-change: transform;
}

/* ---------- D-pad 形态 ---------- */

/* 4 键模式下底座变方,内部 3×3 网格分布。 */
.move-pad:has(.move-pad-key) {
  border-radius: 12px;
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  grid-template-rows: 1fr 1fr 1fr;
  gap: 4px;
  padding: 8px;
  background: var(--joystick-base, rgba(255, 255, 255, 0.08));
}

.move-pad-key {
  appearance: none;
  background: var(--joystick-knob, rgba(255, 255, 255, 0.15));
  border: 1px solid var(--joystick-knob-border, rgba(255, 255, 255, 0.3));
  border-radius: 8px;
  color: var(--text-h, #fff);
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.move-pad-key:active {
  background: var(--joystick-knob-border, rgba(255, 255, 255, 0.55));
  transform: scale(0.95);
}

/* 4 键分别落在 12/3/6/9 点钟。 */
.move-pad-key--n { grid-area: 1 / 2; }
.move-pad-key--e { grid-area: 2 / 3; }
.move-pad-key--s { grid-area: 3 / 2; }
.move-pad-key--w { grid-area: 2 / 1; }

/* ---------- 主题覆写(沿用 Joystick 原样式) ---------- */

:root[data-theme='light'] .move-pad {
  background: var(--joystick-base, rgba(0, 0, 0, 0.06));
  border-color: var(--joystick-border, rgba(0, 0, 0, 0.15));
}

:root[data-theme='light'] .move-pad-knob {
  background: var(--joystick-knob, rgba(0, 0, 0, 0.25));
  border-color: var(--joystick-knob-border, rgba(0, 0, 0, 0.35));
}

:root[data-theme='light'] .move-pad-key {
  background: var(--joystick-knob, rgba(0, 0, 0, 0.1));
  border-color: var(--joystick-knob-border, rgba(0, 0, 0, 0.25));
  color: var(--text-h, #000);
}

:root[data-theme='light'] .move-pad-key:active {
  background: var(--joystick-knob-border, rgba(0, 0, 0, 0.4));
}
```

- [ ] **Step 2: 跑 typecheck + build**

Run:
```bash
npm run typecheck
npm run build
```
Expected: 都通过。如果 `vite build` 失败说找不到 CSS import,检查 `MovePad.tsx` 末尾的 `import './MovePad.css'` 是否存在。

- [ ] **Step 3: Commit**

```bash
git add src/render/MovePad.css
git commit -m "feat(render): MovePad 样式 (摇杆 + D-pad)"
```

---

## Task 8: 删除 Joystick.tsx + Joystick.css

**Files:**
- Delete: `src/render/Joystick.tsx`
- Delete: `src/render/Joystick.css`

- [ ] **Step 1: grep 确认无其他引用**

Run:
```bash
git grep -l "Joystick" -- 'src/**/*.ts' 'src/**/*.tsx' 'src/**/*.css' ':!src/render/Joystick.tsx' ':!src/render/Joystick.css' ':!docs/**' ':!*.md'
```
Expected: 仅有 `src/render/gameLoop.ts` 的注释(以 `*` 开头的 `* Joystick 重新挂载` 之类),**没有任何 import / 引用**。如果有 import 行引用 `Joystick`,先把它替换成 `MovePad`,再继续。

- [ ] **Step 2: 删除两个文件**

Run:
```bash
rm src/render/Joystick.tsx src/render/Joystick.css
```

- [ ] **Step 3: 跑 typecheck + test 确认没破坏**

Run:
```bash
npm run typecheck
npm test
```
Expected: 如果 `App.tsx` 还在 import Joystick,typecheck 会失败 —— 这是预期的,**本步允许 typecheck 失败**(Task 10 改 App.tsx)。检查重点:`npm test` 本身**不应**因 Joystick 删除而新增失败(Task 10 之前的代码不应有 Joystick 测试)。

- [ ] **Step 4: Commit**

```bash
git add -u src/render/Joystick.tsx src/render/Joystick.css
git commit -m "refactor(render): 删除 Joystick 组件 (由 MovePad 替代)"
```

---

## Task 9: Hud 切换按钮

**Files:**
- Modify: `src/render/Hud.tsx`
- Modify: `src/render/Hud.css`
- Create: `src/render/Hud.test.tsx`

- [ ] **Step 1: 写失败测试**

创建 `src/render/Hud.test.tsx`:

```tsx
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, fireEvent } from '@testing-library/react'
import { Hud } from './Hud'
import { useSettings } from '../app/store/settingsStore'

// 复位 store 到默认值,避免 setMoveMode 污染后续测试。
function resetSettings(): void {
  useSettings.setState({
    algorithm: 'dfs',
    theme: 'auto',
    gridSize: 'medium',
    level: 'procedural',
    moveMode: 'joystick',
  })
}

describe('Hud 移动方式切换按钮', () => {
  beforeEach(() => resetSettings())
  afterEach(() => resetSettings())

  it('viewportMode=mobile 时渲染 .hud-move-mode 按钮', () => {
    const { container } = render(
      <Hud
        onNewMaze={vi.fn()}
        onReset={vi.fn()}
        moves={0}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onRecenter={vi.fn()}
        viewportMode="mobile"
      />,
    )
    expect(container.querySelector('.hud-move-mode')).not.toBeNull()
  })

  it('viewportMode=desktop 时不渲染 .hud-move-mode 按钮', () => {
    const { container } = render(
      <Hud
        onNewMaze={vi.fn()}
        onReset={vi.fn()}
        moves={0}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onRecenter={vi.fn()}
        viewportMode="desktop"
      />,
    )
    expect(container.querySelector('.hud-move-mode')).toBeNull()
  })

  it('点击切换按钮后 store 的 moveMode 翻转', () => {
    const { container } = render(
      <Hud
        onNewMaze={vi.fn()}
        onReset={vi.fn()}
        moves={0}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onRecenter={vi.fn()}
        viewportMode="mobile"
      />,
    )
    expect(useSettings.getState().moveMode).toBe('joystick')
    const btn = container.querySelector<HTMLButtonElement>('.hud-move-mode')!
    fireEvent.click(btn)
    expect(useSettings.getState().moveMode).toBe('keys')
    fireEvent.click(btn)
    expect(useSettings.getState().moveMode).toBe('joystick')
  })

  it('按钮 aria-label 反映当前模式', () => {
    const { container } = render(
      <Hud
        onNewMaze={vi.fn()}
        onReset={vi.fn()}
        moves={0}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onRecenter={vi.fn()}
        viewportMode="mobile"
      />,
    )
    const btn = container.querySelector<HTMLButtonElement>('.hud-move-mode')!
    expect(btn.getAttribute('aria-label')).toContain('摇杆')
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/render/Hud.test.tsx`
Expected: FAIL — `Hud` 当前不接收 `viewportMode` prop / 没有 `.hud-move-mode` 按钮。

- [ ] **Step 3: 改 Hud.tsx**

在 `src/render/Hud.tsx` 中:

1. import 顶部加 `import type { MoveMode } from '../app/store/settings'`
2. import 顶部加 `import type { ViewportMode } from '../app/hooks/useViewportMode'`
3. 在 `HudProps` 接口里加 `viewportMode: ViewportMode`
4. 在 `Hud` 函数签名里加 `viewportMode: ViewportMode` 入参
5. 在 `useSettings` 订阅块下方加:
   ```ts
   const moveMode = useSettings((s) => s.moveMode)
   const setMoveMode = useSettings((s) => s.setMoveMode)
   ```
6. 在 `THEME_ICON` 之上加:
   ```ts
   const MOVE_ICON: Readonly<Record<MoveMode, string>> = {
     joystick: '🎮',
     keys: '⌨',
   }
   const MOVE_LABEL: Readonly<Record<MoveMode, string>> = {
     joystick: '移动方式:摇杆(点击切换为方向键)',
     keys: '移动方式:方向键(点击切换为摇杆)',
   }
   ```
7. JSX 里在主题按钮**之前**插入条件按钮:
   ```tsx
   {viewportMode === 'mobile' && (
     <button
       className="hud-btn hud-move-mode"
       onClick={() => setMoveMode(moveMode === 'joystick' ? 'keys' : 'joystick')}
       type="button"
       aria-label={MOVE_LABEL[moveMode]}
       title={MOVE_LABEL[moveMode]}
     >
       <span aria-hidden="true">{MOVE_ICON[moveMode]}</span>
     </button>
   )}
   ```

- [ ] **Step 4: 改 Hud.css 加 .hud-move-mode 样式**

在 `src/render/Hud.css` 末尾追加:

```css
.hud-move-mode {
  min-width: 44px;
  font-size: 16px;
  line-height: 1;
}
```

- [ ] **Step 5: 跑测试确认通过**

Run: `npm test -- src/render/Hud.test.tsx`
Expected: 4/4 PASS。

- [ ] **Step 6: Commit**

```bash
git add src/render/Hud.tsx src/render/Hud.css src/render/Hud.test.tsx
git commit -m "feat(render): Hud 加移动方式切换按钮 (仅移动端)"
```

---

## Task 10: App.tsx 接线

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: 改 App.tsx**

在 `src/App.tsx` 中:

1. 删 `import { Joystick, type JoystickHandle } from './render/Joystick'`
2. 加 `import { MovePad, type MovePadHandle } from './render/MovePad'`
3. `const joystickRef = useRef<JoystickHandle | null>(null)` → `const movePadRef = useRef<MovePadHandle | null>(null)`
4. 在 `const moves = useGameStore((s) => s.moves)` 附近加 `const moveMode = useSettings((s) => s.moveMode)`
5. `startGameLoop` 的 `getInput` 闭包中: `joystickRef.current?.input` → `movePadRef.current?.input`(`start` 函数和 `getInput` 闭包中两处)
6. JSX: `<Joystick ref={joystickRef} />` → `<MovePad ref={movePadRef} mode={moveMode} />`
7. `<Hud ...>` 标签里加 `viewportMode={viewportMode}` prop

- [ ] **Step 2: 跑 typecheck + 全测试**

Run:
```bash
npm run typecheck
npm test
```
Expected: 0 错误;所有测试 PASS。

- [ ] **Step 3: Commit**

```bash
git add src/App.tsx
git commit -m "refactor(app): 接线 MovePad 替代 Joystick,Hud 透传 viewportMode"
```

---

## Task 11: 全验证

- [ ] **Step 1: 跑 lint + typecheck + test + build**

Run:
```bash
npm run lint
npm run typecheck
npm test
npm run build
```
Expected: 全部 0 错误 / 0 警告。如果 lint 报 unused 警告,按警告位置修。

- [ ] **Step 2: dev server smoke**

Run:
```bash
npm run dev
```
在浏览器(桌面):
- 访问 `http://localhost:5173`(或 vite 输出的端口)
- 移动方式切换按钮**不应该**出现(viewportMode=desktop)
- 键盘 WASD/Arrow 仍能控制玩家

在浏览器(移动端模拟,DevTools 切到 iPhone SE):
- 移动方式切换按钮**应该**出现(主题按钮之前)
- 摇杆模式:看到左下角圆形底座 + 中心 knob
- 点击切换按钮 → 4 键模式:看到 4 个方向键
- 点击"↑" → 玩家向上走一格
- 刷新页面 → 4 键仍在(持久化验证)

- [ ] **Step 3: 检查 working tree 干净**

Run:
```bash
git status
```
Expected: 仅有 `docs/superpowers/specs/2026-06-05-mobile-move-mode-design.md`(已 stage,未 commit) + 之前会话遗留的 `App.tsx` / `useViewportGestures.*` / `Hud.css` / `DebugOverlay.tsx` 删除。这些遗留**不是**本 PR 范围,按用户决定是单独提交还是丢弃。

---

## 自审结果(写完后)

**Spec 覆盖检查**:

| Spec 节 | 覆盖 Task |
|---|---|
| Goals (HUD 按钮 / 4 键 / 持久化 / 桌面端兼容 / 内核零侵入) | 9, 6, 1, 10, 11 |
| Non-Goals | 隐含,无 Task |
| Product Decisions 表(10 行) | 9, 5, 6, 1, 7, 4, 5, 5, 4, 5 |
| 模块布局表(13 个文件) | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 |
| 单一 MovePad 取代 Joystick | 5, 6, 7, 8, 10 |
| 状态流向图 | 9, 10 |
| Pure Functions (`dpadDirection`) | 3 |
| `createDpadInput` DOM 粘合 | 4 |
| MovePad 组件接口 | 5, 6 |
| Hud 改动 | 9 |
| `PersistedSettings` 改动 | 1 |
| `useSettings` 改动 | 2 |
| App.tsx 改动 | 10 |
| Test Strategy | 3, 4, 5, 6, 1 |
| Error Handling | Task 4 集成测试覆盖 |
| Migration & Rollout | 全部 10 Task + Task 11 验证 |

**类型一致性检查**:

- `MoveMode` 在 Task 1 定义 → Task 2, Task 5/6, Task 9 都引自 `'../app/store/settings'` ✅
- `MovePadHandle` 在 Task 5 定义 → Task 6 测试, Task 10 App.tsx 用同一名字 ✅
- `dpadDirection` 签名 `(pressed: ReadonlySet<Direction>) => Direction | null` 在 Task 3 定义 → Task 4 `createDpadInput` 内调用 ✅
- `PersistedSettings.version = 2` 在 Task 1 定义 → Task 2 `toPersisted` 引用 `SETTINGS_VERSION = 2 as const` ✅
- `Hud` 的 `viewportMode: ViewportMode` prop 在 Task 9 定义 → Task 10 App.tsx 透传 ✅
- `setMoveMode` 在 Task 2 定义 → Task 9 Hud 调用 ✅

**占位符扫描**:

- 无 TBD / TODO / "待定"
- 无 "适当错误处理" / "类似 Task N" 引用
- 每步含具体代码 / 命令
