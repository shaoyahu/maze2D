# Mobile 移动方式切换：摇杆 / 上下左右 4 键

**Date:** 2026-06-05
**Status:** Approved design, pending implementation

## Background

当前移动端只有一种移动控件:`Joystick.tsx` 的虚拟摇杆,固定在画布
左下角的 120×120 圆。某些用户(尤其横屏或用双手食指/拇指点
屏的玩家)对方向键的偏好更强:每按一个键走一格,肌肉记忆更直接,
也不需要把手指从画布区挪到摇杆底座。

桌面端不受影响:键盘的 Arrow / WASD 一直工作。

## Goals

- 移动端 HUD 上增加一个图标按钮,允许玩家在 **摇杆** 与
  **上下左右 4 键** 两种移动方式间切换
- 4 键模式下,4 个方向键**占据原摇杆位置**(左下角 120×120 区域),
  D-pad 风格排布(3×3 网格中心空,4 个方向键分别位于 12/3/6/9 点钟
  方位),每个按钮 ~60×60 圆,按下高亮
- 玩家的移动方式偏好**跨刷新保留**(localStorage 持久化)
- 桌面端行为兼容:键盘输入继续工作,MovePad 通过 CSS `display: none`
  屏蔽(与原 Joystick 契约一致),HUD 切换按钮**仅在移动端显示**
- 内核零侵入:`gameLoop` / `attemptMove` / `stepTween` / `Direction`
  全部不动,只是 `InputSource` 的实现从单一摇杆变成"摇杆 或 4 键"
  二选一

## Non-Goals

- 不做 4 键以外的输入设备(手柄、滑动、双击、双指)
- 不做"按住连续输入"——4 键是一次按一格,与摇杆一致走游戏循环的
  补间锁
- 不做 4 键的"自动摇杆" / "滑动转方向" 等混合模式
- 不改 `useKeyboardInput`(桌面端键盘照旧);4 键 UI 仅在移动端
  渲染,移动端时桌面键盘路径仍按 `aggregateInput` 顺序继续生效
- 不改 Joystick 的死区/滞后算法 — D-pad 的"死区"由"按钮未按下"
  自然表达
- 不为桌面端暴露 HUD 切换按钮(用户原话明确"在移动端的 HUD 上")

## Product Decisions(用户已拍板)

| 问题 | 决策 |
|---|---|
| 切换按钮放哪? | HUD 上,主题按钮**之前**,图标按钮样式与 `.hud-theme` 同形 |
| 按钮是图标还是文字? | 图标,显示当前模式(`🎮` = 摇杆,`⌨` = 4 键);`aria-label` 描述"点击切换到 X" |
| 4 键 UI 占哪? | 原 Joystick 位置(左下角 120×120 fixed) |
| 4 键按钮形态? | D-pad 风格,3×3 网格中间空,4 个 ~60×60 圆,外圈描边与 Joystick 底座一致,按下高亮 |
| 偏好是否持久化? | 是,跨刷新保留 |
| 桌面端是否显示切换按钮? | 否 |
| 桌面端是否显示 4 键 UI? | 否(CSS 整体 `display: none`) |
| 4 键按钮的图标? | `↑` `↓` `←` `→` 四个 Unicode 箭头 |
| 多键同时按? | 固定优先级 `N > E > S > W`(4 键没有"按下顺序"信号,需要确定性;桌面键盘的多键走 `useKeyboardInput` 的 last-pressed,与此处独立) |
| 4 键按下是否震动? | 否(避免每次点都嗡嗡响;摇杆首次触发仍震) |

## Architecture

### 模块布局

| 路径 | 类型 | 作用 |
|---|---|---|
| `src/input/dpadInput.ts` | 新增 | 4 键 `InputSource`,与 `joystickInput.ts` 对称 |
| `src/input/dpadInput.test.ts` | 新增 | 纯函数 + DOM 集成 |
| `src/render/Joystick.tsx` | 删除 | 整体并入 `MovePad.tsx` |
| `src/render/Joystick.css` | 删除 | 整体并入 `MovePad.css` |
| `src/render/MovePad.tsx` | 新增 | 通用移动控件容器,根据 `mode` 渲染摇杆或 4 键 |
| `src/render/MovePad.css` | 新增 | 摇杆形态 + D-pad 形态样式 |
| `src/render/MovePad.test.tsx` | 新增 | mount / mode 切换 / 清理 |
| `src/render/Hud.tsx` | 改 | 加 `moveMode` 订阅 + 切换按钮 |
| `src/render/Hud.css` | 改 | `.hud-move-mode` 样式(参考 `.hud-theme`) |
| `src/app/store/settings.ts` | 改 | `PersistedSettings` 加 `moveMode`,`SETTINGS_VERSION` 1→2 |
| `src/app/store/settings.test.ts` | 改 | v1 回落 / v2 接受 / 缺字段回落 |
| `src/app/store/settingsStore.ts` | 改 | `useSettings` 加 `moveMode` / `setMoveMode` |
| `src/App.tsx` | 改 | `joystickRef` → `movePadRef`;订阅 `moveMode` 传给 `MovePad` |

依赖方向(箭头表示"import 方向"):

```
input/joystickInput.ts        input/dpadInput.ts
       ↑                              ↑
       +--------------+---------------+
                      |
                      v
            render/MovePad.tsx   ← render/Hud.tsx
                                    ↑
                            app/store/settingsStore.ts
                                    ↑
                              App.tsx
```

`input/dpadInput.ts` 与 `joystickInput.ts` 同形 —— 都需要在 DOM 元素
上挂事件,所以并非纯函数模块。这与既有契约一致,不破坏
`src/game/` 的"无 DOM"硬约束(`input/*` 不属于 `src/game/`)。

`dpadInput.ts` 仍导出纯函数 `dpadDirection(pressed)` 便于单测,
无 DOM 依赖。

### 单一 `MovePad` 取代 `Joystick`

理由:
- 一个 ref(`movePadRef`)在 `App` 端已经足够;两种模式互斥
- `MovePad` 内部根据 `mode` 决定挂载哪种 `InputSource` 到 `inputRef`
- `MovePadHandle` 形态与原 `JoystickHandle` **完全相同**:
  `{ readonly input: InputSource | null }`
- `App` 端 `startGameLoop` 的 `getInput` 闭包**不需要改** —— 只需把
  `joystickRef.current?.input` 换成 `movePadRef.current?.input`

切换时机的正确性已在 commit `e0612fe` 解决:`getInput` 闭包每帧
重读 ref,所以即使 mode 切换瞬间 `input` 短暂为 `null`,`getInput`
里的守卫 `if (!kk || !jj) return null` 也能跳过本帧。

### 状态流向

```
+---------------------------+        +------------------+
| useSettings               |        | Hud              |
|  moveMode: MoveMode       | -----> | 切换按钮 onClick |
|  setMoveMode(m)           |        |  setMoveMode(...) |
+---------------------------+        +------------------+
        |                                       |
        v                                       |
+---------------------------+                   |
| App.tsx                   |                   |
|  moveMode = useSettings() |                   |
|  movePadRef = useRef()    | <-----------------+
+---------------------------+
        |
        v
+---------------------------+        +------------------+
| <MovePad mode={moveMode}  | -----> | game loop        |
|   ref={movePadRef} />     |        |  getInput:       |
+---------------------------+        |   aggregateInput |
                                     |   ([kb, mpRef?.input])
                                     +------------------+
```

`moveMode` 是唯一真相源,`MovePad` 是它的纯渲染;`setMoveMode`
同时落 `localStorage`(沿用 `saveSettings` 现有链路)。

## Pure Functions in `dpadInput.ts`

### `dpadDirection(pressed): Direction | null`

```ts
export function dpadDirection(pressed: ReadonlySet<Direction>): Direction | null
```

- `pressed.size === 0` → 返回 `null`
- 单键:返回该方向
- 多键:按优先级 `N > E > S > W`(对称,与 `useKeyboardInput` 的
  `order[order.length-1]` last-pressed 行为**略有不同** —— 4 键
  没有"按下顺序"信号,需要确定性优先级,否则多指同时按
  上下会跳)
- 不需要 `current` 参数 —— 4 键按下即承诺,无抖动问题

### `createDpadInput(el): InputSource`

DOM 粘合层,与 `createJoystickInput` 同形。

- 在 `el` 内查找 4 个 `[data-dir]` 按钮(或 `el` 本身就是容器,
  内部由 `MovePad` 渲染 4 个按钮 —— 选后者,`createDpadInput` 只
  接管 `el` 内部 `data-dir` 元素)
- 维护内部 `pressed: Set<Direction>`
- pointerdown:把 `data-dir` 加进 `pressed`
- pointerup / pointercancel / pointerleave:从 `pressed` 删
- `read()`:调 `dpadDirection(pressed)` 返回方向或 `null`
- `destroy()` 移除所有监听器,清空 `pressed`

## `MovePad` 组件

### 接口

```ts
export interface MovePadProps {
  mode: MoveMode
}
export interface MovePadHandle {
  readonly input: InputSource | null
}
export const MovePad = forwardRef<MovePadHandle, MovePadProps>(...)
```

### 内部实现要点

- `useImperativeHandle` 暴露 `{ get input() { return inputRef.current } }`
  —— 形态与 `JoystickHandle` 一致
- `useEffect` 依赖 `mode`:
  1. 销毁旧 source(若存在):`old.destroy()`
  2. 取 `baseRef.current`(`el`);若为 null,return
  3. 按 `mode` 创建新 source 并赋给 `inputRef.current`:
     - `mode === 'joystick'` → `createJoystickInput(base, { onMove(dx, dy) { knob.style.transform = ... } })`
     - `mode === 'keys'` → `createDpadInput(base)`
  4. 清理函数再 destroy 一次
- JSX:
  ```tsx
  <div className="move-pad" ref={baseRef}>
    {mode === 'joystick' ? (
      <div className="move-pad-knob" ref={knobRef} />
    ) : (
      <>
        <button className="move-pad-key move-pad-key--n" data-dir="N" type="button" aria-label="上">↑</button>
        <button className="move-pad-key move-pad-key--e" data-dir="E" type="button" aria-label="右">→</button>
        <button className="move-pad-key move-pad-key--s" data-dir="S" type="button" aria-label="下">↓</button>
        <button className="move-pad-key move-pad-key--w" data-dir="W" type="button" aria-label="左">←</button>
      </>
    )}
  </div>
  ```
- D-pad 用 CSS Grid 3×3 布局:`grid-template-areas` 把
  N/E/S/W 放在 12/3/6/9 点钟方位,中心用 `grid-area: 2/2` 占位
  (`visibility: hidden`,不接收 pointer)

### 桌面端屏蔽

`MovePad.css` 顶端继承原 `Joystick.css` 桌面端隐藏规则:

```css
@media (min-width: 769px) {
  .move-pad { display: none; }
}
```

breakpoint 与 `useViewportMode.ts` 的 768px / 769px 一致,改时两边
同步。

## `Hud` 改动

### 订阅

```ts
const moveMode = useSettings((s) => s.moveMode)
const setMoveMode = useSettings((s) => s.setMoveMode)
```

### 新 prop

```ts
export interface HudProps {
  // ...原 props
  viewportMode: ViewportMode  // 新:用于条件渲染切换按钮
}
```

### 按钮(放在主题按钮**之前**)

```tsx
const MOVE_ICON: Record<MoveMode, string> = {
  joystick: '🎮',
  keys: '⌨',
}
const MOVE_LABEL: Record<MoveMode, string> = {
  joystick: '移动方式:摇杆(点击切换为方向键)',
  keys: '移动方式:方向键(点击切换为摇杆)',
}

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

### CSS

`.hud-move-mode` 与 `.hud-theme` 同形:

```css
.hud-move-mode {
  min-width: 44px;
  font-size: 16px;
  line-height: 1;
}
```

## `PersistedSettings` 改动

```ts
// src/app/store/settings.ts
export type MoveMode = 'joystick' | 'keys'

export interface PersistedSettings {
  version: 2                    // bump 1 → 2
  algorithm: AlgoId
  theme: Theme
  gridSize: GridSizeId
  level: LevelId
  moveMode: MoveMode            // 新增
}

export const DEFAULT_SETTINGS: PersistedSettings = {
  version: 2,
  algorithm: 'dfs',
  theme: 'auto',
  gridSize: 'medium',
  level: 'procedural',
  moveMode: 'joystick',         // 默认
}

export const SETTINGS_VERSION = 2 as const

const MOVE_MODES: readonly MoveMode[] = ['joystick', 'keys']
```

`isValidSettings` 增加 `moveMode` 字段校验,`loadSettings` 投影时
带上,`saveSettings` 经 `toPersisted` 自动写入(后者也要加
`moveMode`)。

**兼容性:** 旧 v1 payload 因 `version !== 2` 校验失败 → 回落
`DEFAULT_SETTINGS`(含 `moveMode: 'joystick'`)。用户会丢失一次
偏好选择,但下次写入即升 v2。可接受。

## `useSettings` 改动

```ts
// src/app/store/settingsStore.ts
export interface SettingsStore {
  algorithm: AlgoId
  theme: Theme
  gridSize: GridSizeId
  level: LevelId
  moveMode: MoveMode          // 新增
  setAlgorithm: (a: AlgoId) => void
  setTheme: (t: Theme) => void
  setGridSize: (g: GridSizeId) => void
  setLevel: (l: LevelId) => void
  setMoveMode: (m: MoveMode) => void   // 新增
}
```

`setMoveMode` 实现对称,写完调 `saveSettings(toPersisted(get()))`。
`toPersisted` 同步加 `moveMode`。

## `App.tsx` 改动

```tsx
- const joystickRef = useRef<JoystickHandle | null>(null)
+ const movePadRef = useRef<MovePadHandle | null>(null)
+ const moveMode = useSettings((s) => s.moveMode)
- import { Joystick, type JoystickHandle } from './render/Joystick'
+ import { MovePad, type MovePadHandle } from './render/MovePad'
```

`startGameLoop` 的 `getInput` 闭包中:
```tsx
- const jj = joystickRef.current?.input
+ const jj = movePadRef.current?.input
```

JSX:
```tsx
- <Joystick ref={joystickRef} />
+ <MovePad ref={movePadRef} mode={moveMode} />
```

`Hud` 增加 `viewportMode` prop 透传(用于条件渲染切换按钮):

```tsx
<Hud
  ...原 props
  viewportMode={viewportMode}
/>
```

## Test Strategy

### `dpadInput.test.ts`(新)

- **纯函数**:
  - `dpadDirection(new Set())` → `null`
  - `dpadDirection(new Set(['N']))` → `'N'`
  - `dpadDirection(new Set(['N', 'E']))` → `'N'`(优先级)
  - `dpadDirection(new Set(['E', 'S']))` → `'E'`
  - `dpadDirection(new Set(['S']))` → `'S'`
- **集成**(jsdom):
  - 模拟 pointerdown 在 `[data-dir="N"]` 上 → `read()` 返回 `'N'`
  - 模拟 pointerup 后 → `read()` 返回 `null`
  - destroy 移除监听器后,再触发 pointerdown 不再更新 `pressed`

### `MovePad.test.tsx`(新)

- `ref.current.input` 是 `InputSource` 实例
- 初次 `mode='joystick'`,effect 后 `input` 非 null
- 切到 `mode='keys'`,旧 input 已被 destroy,新 input 非 null 且
  类型为 dpad source(通过 `read()` 在没按键时返回 `null` 验证)
- 切回 `'joystick'`,旧 dpad 已 destroy,新 joystick source 接管
- unmount → 最后的 input 被 destroy

### `settings.test.ts`(改)

- `isValidSettings({ version: 1, ... })` → `false`
- `isValidSettings({ version: 2, algorithm, theme, gridSize, level, moveMode: 'joystick' })` → `true`
- `isValidSettings({ version: 2, ..., moveMode: 'invalid' })` → `false`
- `loadSettings` 喂 v1 JSON → 回落 `DEFAULT_SETTINGS`(`moveMode: 'joystick'`)
- `loadSettings` 喂合法 v2 JSON → 投影所有字段含 `moveMode`
- `saveSettings` 写出的 JSON 含 `version: 2` 和 `moveMode`

### 回归

- `App.tsx` 中 `aggregateInput` 行为不变 → `aggregateInput.test.ts`
  不动
- `useKeyboardInput` 不动 → 现有测试不绿即回归
- 桌面端 viewportMode 下 MovePad 视觉屏蔽(由 CSS 接管)→ 不需
  新增 React 测试

## Error Handling

- 持久化失败:`saveSettings` 已有 `try/catch`,新增字段后行为不变
- v1 → v2 兼容:旧 payload 自动回落默认(用户丢一次偏好,不算数据
  丢失)
- 模式切换时输入残留:旧 source `destroy()` 同步清空 `pressed` /
  `current`;新 source 首次 `read()` 必返回 `null`;`getInput` 闭包
  已有 `if (!kk || !jj) return null` 守卫,游戏循环不会因为
  `input` 短暂为 `null` 而崩溃
- 视口模式变化:移动端切到桌面端,`moveMode` 保持但 UI 通过 CSS
  隐藏,桌面端键盘继续工作;反向同理。`moveMode` 不强制与
  `viewportMode` 联动
- D-pad 多指同时按:由 `dpadDirection` 优先级解决,确定性输出
- `setPointerCapture` / `releasePointerCapture` 异常:沿用
  `joystickInput` 的 try/catch 写法

## Migration & Rollout

- 不删 `Joystick.tsx` / `Joystick.css` 之前要 grep 全文确认无其他
  引用 —— 当前引用点只有 `App.tsx`
- 一次 PR 包含:
  1. `settings.ts` + `settingsStore.ts` schema v2
  2. `dpadInput.ts` + 测试
  3. `MovePad.tsx` + `MovePad.css` + 测试
  4. 删除 `Joystick.tsx` / `Joystick.css`
  5. `Hud.tsx` + `Hud.css` 切换按钮
  6. `App.tsx` 接线
- 不分阶段:渲染层 + 输入层 + 设置层一起改;内核零侵入;现有
  桌面端键盘路径完全不变

## Open Questions

无。已跟用户对齐所有产品决策。
