# Mobile Viewport — 自由拖拽 + 双指缩放

**Date:** 2026-06-04
**Status:** Approved design, pending implementation

## Background

当前移动端 viewport 行为有两个痛点:

1. **相机总是把玩家锁在屏幕中心**。`MazeCanvas.tsx` 的 effect 在
   `playerCell` 变化时强制 `panRef.current = { x: 0, y: 0 }`,配合
   `clampPan` 的"玩家在屏幕内"兜底约束,让玩家永远不会跑到屏幕外。
   这意味着拖拽相机后玩家每走一步,视口又跳回玩家身上 — 看不到更
   远处的迷宫结构,也不利于"提前规划路线"。

2. **没有缩放控制**。小迷宫(zoom<1)直接走 desktop 全图可见路径;
   大迷宫(zoom≥1)固定为 7 格填满屏幕。玩家想看更细的格子结构
   或者退后一步看更大的区域,都做不到。

## Goals

- 移动端拖拽相机后,玩家可以**完全出屏幕**;`clampPan` 只要求屏幕
  与迷宫有重叠,不再兜底"玩家在屏幕内"
- 双指捏合支持**两指中点缩放**(Google Maps 风格),范围
  `userZoom ∈ [0.5, 3]`,作用于 `baseZoom` 之上
- 提供"回中" affordance:画布**双击** + HUD 上的 `+` / `-` / `回中`
  三个按钮
- HUD 在移动端布局优化(两行 + 折叠次要控制)
- 桌面端行为兼容:wheel 缩放 + 同样的 HUD 按钮(与移动端一致)
- 玩家视觉坐标、tween 节奏、游戏循环**完全不动**;这是渲染层
  的纯改造,内核零侵入

## Non-Goals

- 不做平滑缩放动画(`prefers-reduced-motion` 已经覆盖 tween 跳过,
  缩放直接 jump to target — 像地图 app 那样)
- 不做双指 rotate / tilt
- 不做"最小缩放下完整看到迷宫" — `userZoom = 0.5` 在 30×30 迷宫
  上仍只看到 14 格左右,需要拖拽看其余部分
- 不改 PC 端键盘移动的 `useKeyboardInput` / 摇杆的
  `joystickInput`,输入层完全不动

## Product Decisions(用户已拍板)

| 问题 | 决策 |
|---|---|
| 玩家移动时相机跟谁? | 玩家可出屏幕,无任何跟随约束 |
| 找回玩家的 affordance? | 双击画布 + HUD "回中" 按钮 |
| 缩放范围? | 连续 0.5x ~ 3x |
| 缩放中心? | 两指中点(Google Maps 风格) |
| 缩放 UI? | 双指 + 三个 HUD 按钮(`+` / `-` / `回中`) |
| `+` / `-` 步进? | ×1.25(从 1 出发约 10 档到 3) |
| 桌面端是否也显示按钮? | 是,与移动端一致 |
| 迷宫变了 / 重置玩家 / 回中 | 迷宫变 → pan+zoom 全重置;重置玩家 → 仅 pan 归零;回中按钮/双击 → pan+zoom 全重置 |
| 移动端 HUD 布局? | 两行:主行(关卡+步数+主题),次行(动作+高级) |

## Architecture

### 模块布局

| 路径 | 类型 | 作用 |
|---|---|---|
| `src/render/viewport.ts` | 改 | 新增纯函数;`clampPan` 改公式 |
| `src/app/hooks/useViewportGestures.ts` | 新增 | 收口所有手势;对外暴露 `canvasRef` + viewport 状态 + 控制方法 |
| `src/app/hooks/useViewportGestures.test.ts` | 新增 | hook 单元测试 |
| `src/render/MazeCanvas.tsx` | 改 | 改 prop-driven,删自身手势逻辑 |
| `src/render/Hud.tsx` + `Hud.css` | 改 | 新增三个按钮,移动端两行布局 |
| `src/render/MazeCanvas.test.tsx` | 改 | 旧 pan-reset 测试改写;新增 zoom 路径断言 |
| `src/render/viewport.test.ts` | 改 | 新增 zoom / recenter 测试;`clampPan` 期望改写 |

依赖方向(箭头表示"import 方向"):

```
viewport.ts (纯, 无 React/DOM/Canvas)
   ↑
useViewportGestures.ts (hook, 只 import viewport.ts + React)
   ↑
MazeCanvas.tsx (canvas host)
Hud.tsx (UI buttons → setZoom / recenter / resetPan)
App.tsx (持有 hook 实例,向下分发)
```

`viewport.ts` 保持 **无 React / DOM / Canvas 依赖** — 这是
`CLAUDE.md` 的硬约束。

### `useViewportGestures` 放在 App 层

理由: `Hud` 跟 `MazeCanvas` 都需要它的 API
(`setZoom` 给 `+`/`-`,`recenter` 给回中按钮/双击,`resetPan` 给重新开始,
`canvasRef` 给 MazeCanvas)。`viewportMode` 也在 App 层,`enabled` 自然
跟它同处。

`MazeCanvas` 删内部 `canvasRef` / `panRef` / `isDraggingRef` /
`lastPointerRef` / `cameraEnabled` state,改 prop-driven。

### 状态流向

```
+---------------------------+        +------------------+
| useViewportGestures       |        | MazeCanvas       |
| - panRef (current)        | <----- | (read in redraw) |
| - zoomRef (current)       |        +------------------+
| - setZoom(n)              |
| - recenter()  pan=0,zoom=1|        +------------------+
| - resetPan() pan=0        | <----- | Hud buttons      |
+---------------------------+        | (onClick)        |
        ^                            +------------------+
        |
+-------+---------------------------------------+
| App.tsx (持有 hook 实例, 调用点)             |
+----------------------------------------+
```

60Hz 的 redraw **不**走 React 订阅 — 组件用 `panRef.current` /
`zoomRef.current` 直接读,跟现有 `MazeCanvas` 一样的模式。

## Pure Functions in `viewport.ts`

### `clampZoom(zoom, min, max): number`

把 `userZoom` 夹到 `[min, max]`。常量导出:

```ts
export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 3
```

### `zoomAroundPoint(state, anchor, factor): { pan, zoom }`

双指中点缩放的核心纯函数。

参数:
- `state = { pan, zoom }` — 缩放前的 viewport
- `anchor` — 两指中点在屏幕坐标(clientX, clientY)
- `factor` — `newZoom / oldZoom`

数学推导: 设屏幕点 A,缩放前后必须落在世界点 W 的同处。
```
old: A = (W - pw)*oldZoom + canvas/2 + oldPan
new: A = (W - pw)*newZoom + canvas/2 + newPan
=> newPan = oldPan + (A - canvas/2 - oldPan) * (1 - factor)
```

注意 `canvas/2` 是 `canvasSize.width/2` / `canvasSize.height/2`,
**单轴独立**;函数内部对 x/y 各自做。

### `recenterPan(playerWorld, zoom, canvas, mazeWorld): { x: 0, y: 0 }`

返回 `{ x: 0, y: 0 }`,纯常量,作为 "回中" 的 pan 目标。zoom 重置
由 hook 层单独处理。

### `clampPan(pan, playerWorld, zoom, canvas, mazeWorld): { x, y }` — 改

新约束 = "屏幕与迷宫至少有一个 cell 的重叠"。"玩家在屏幕内"分支
删除。

新公式(单轴, x):
```
edgeMinX = pw.x*zoom - mazeWorld.width*zoom - canvas.width/2
edgeMaxX = pw.x*zoom + canvas.width/2
```

数学推导: 屏幕左 = `tx + 0` 在世界 X = `pw.x - panX/zoom - canvas.width/(2*zoom)`;
屏幕右 = `pw.x - panX/zoom + canvas.width/(2*zoom)`。要求
"屏幕左 ≤ mazeWorld.width" AND "屏幕右 ≥ 0",化简得上面的区间。

区间宽度 = `mazeWorld.width*zoom + canvas.width`,恒 ≥ canvas.width > 0,
**总是非空**,不再需要兜底。

当 `mazeWorld.width*zoom ≤ canvas.width`(迷宫完全塞得进屏幕)时,
区间宽度 ∈ `[canvas.width, 2*canvas.width]`,允许玩家把迷宫
在屏幕内任意滑动 — 迷宫完全可见,任何 pan 位置都不会丢东西。

### `computeZoom` 不变

继续返回 baseZoom(`NEAR_VIEW_CELLS` 下的固有值)。`effectiveZoom =
baseZoom * userZoom`,在 `MazeCanvas.redraw` 里合成。

## `useViewportGestures` Hook

### 签名

```ts
export interface ViewportGestures {
  /** Hook 自己持有的 canvas ref —— App 把它传给 MazeCanvas。 */
  canvasRef: RefObject<HTMLCanvasElement | null>
  /** 当前 pan 偏移(屏幕像素,CSS px)。 */
  panRef: { current: { x: number; y: number } }
  /** 当前 userZoom ∈ [MIN_ZOOM, MAX_ZOOM]。 */
  zoomRef: { current: number }
  /** 绝对设置 zoom,内部 clampZoom。 */
  setZoom: (next: number) => void
  /** pan → 0,zoom → 1。回中按钮 / 双击 / 迷宫变 用。 */
  recenter: () => void
  /** pan → 0,zoom 不动。重新开始 按钮 用。 */
  resetPan: () => void
}

export function useViewportGestures(opts: {
  enabled: boolean
}): ViewportGestures
```

`opts.enabled = false` 时 hook 完全空跑(不挂事件,refs 永远 0/1),
desktop 模式或小迷宫不会浪费 listener。

### 状态机(全在 hook 内部)

```
active pointers: 0 → 1   = drag 开始(记 startPan, startPointer)
                1 → 2   = drag 锁 pan,pinch 开始(记 startZoom,
                            startDistance, startMid, startPan)
                2 → 1   = pinch 结束,从剩下那点继续 drag
                            (用当前位置重算)
                1 → 0   = drag 结束
```

### 事件处理

- `pointerdown`:
  - 1 指: 记 `startPan`, `startPointer`
  - 2 指: 从 drag 锁定的 pan 出发,记 `startZoom`, `startDistance`,
    `startMid`, `startPan`
- `pointermove`:
  - drag: `pan = clampPan(startPan + delta)`
  - pinch:
    1. `factor = currentDist / startDist`
    2. `newZoom = clampZoom(startZoom * factor, MIN_ZOOM, MAX_ZOOM)`
    3. `effectiveFactor = newZoom / startZoom`(可能被 clamp)
    4. `newPan = zoomAroundPoint({pan: startPan, zoom: startZoom}, midpoint, effectiveFactor).pan`
    5. `panRef.current = newPan; zoomRef.current = newZoom`
- `pointerup` / `pointercancel`: 见状态机
- `dblclick` on canvas: `recenter()`
- `wheel` on canvas: `zoom *= exp(-deltaY * 0.01)`,clamp,然后
  `zoomAroundPoint(pan, mousePos, newZoom/oldZoom)` 调 pan(桌面端
  也能用,虽然不暴露)

### 关键不变量

- hook 内**完全不** `setState`。pan/zoom 用 ref;MazeCanvas 仍然
  60Hz `redraw`,所以 React 树不重渲染
- `panRef` / `zoomRef` 引用稳定,初始化 `{x: 0, y: 0}` / `1`
- `playerWorld` 在 drag/pinch 中由 hook 内部
  `useGameStore.getState().player` 读,避免 stale closure
- 所有事件挂到 `canvasRef.current`(joystick 在另一元素,不抢)

## `MazeCanvas` 改动

### 删除

- 内部 `canvasRef` / `panRef` / `isDraggingRef` / `lastPointerRef`
- `cameraEnabled` 状态(由 prop + layout 派生即可)
- `onPointerDown` / `onPointerMove` / `onPointerUp` /
  `onPointerCancel` 四个回调
- cursor 维护 effect(`grab` / `grabbing`)
- "playerCell 变化 → pan 归零" effect — **这就是 bug 修复**

### 新增

- props: `canvasRef`, `panRef`, `zoomRef`
- `redraw` 内 `effectiveZoom = baseZoom * zoomRef.current`
- 派生 `cameraEnabled = (zoom>=1) && (maze!=null) && (size>0)` —
  用 `useMemo` 而非 state

### 不变

- `redraw(overlay)` 公共接口
- gameLoop 调用方式
- 玩家 / 迷宫 / 主题 / DPR 状态

## HUD 改动

### 新增 props

```ts
interface HudProps {
  onNewMaze: () => void
  onReset: () => void
  moves: number
  onZoomIn: () => void   // 新: setZoom(zoomRef.current * 1.25)
  onZoomOut: () => void  // 新: setZoom(zoomRef.current / 1.25)
  onRecenter: () => void // 新: recenter()
}
```

### 布局

桌面端(>480px): 单行,`+` / `-` / `回中` 插在 `重新开始` 之前。

移动端(≤480px): 两行
```
[关卡]                     [步数]  [●主题]
[+] [−] [回中] [重置] [新迷宫] [算法▾] [尺寸▾]
```

实现:`@media (max-width: 480px)` 块下把 `.hud` 改成 `flex-direction:
column`,`.hud-group` 各自占一行;或者保留 row + wrap,把 viewport
控制组和 procedural 控件一起 wrap 到第二行。具体 CSS 在实现时定。

### 可访问性

- 三个新按钮带 `aria-label`(`放大` / `缩小` / `回中`)
- 44px 触摸目标沿用现有 `.hud-btn` 规则
- `prefers-reduced-motion` 不影响按钮点击(jump to target)

## App.tsx 改动

```tsx
const viewport = useViewportGestures({ enabled: viewportMode === 'mobile' })

// 迷宫变了 → 全重置
useEffect(() => {
  viewport.recenter()
}, [maze])

// 重置玩家 → 只重置 pan
const onReset = useCallback(() => {
  getGame().resetPlayer()
  viewport.resetPan()
}, [viewport])

// ... 渲染
<MazeCanvas
  ref={handleRef}
  canvasRef={viewport.canvasRef}
  panRef={viewport.panRef}
  zoomRef={viewport.zoomRef}
  maze={maze}
  theme={activeTheme}
  viewportMode={viewportMode}
/>
<Hud
  onNewMaze={onNewMaze}
  onReset={onReset}
  moves={moves}
  onZoomIn={() => viewport.setZoom(viewport.zoomRef.current * 1.25)}
  onZoomOut={() => viewport.setZoom(viewport.zoomRef.current / 1.25)}
  onRecenter={viewport.recenter}
/>
```

## Test Strategy

### 纯函数单测(`viewport.test.ts`)

- `clampZoom`: 下界、上界、中间值、NaN 防御
- `zoomAroundPoint`:
  - anchor 在屏幕中心 → pan 不变
  - anchor 在角落 → pan 按公式漂移
  - factor=1 → identity
  - 缩放前后同点不动(回归)
- `recenterPan`: 输出始终 `{x: 0, y: 0}`
- `clampPan` 新行为:
  - maze > screen 时,pan 在大范围区间内可任意
  - 玩家在角落,panX 可以是 `pw.x*zoom - mazeWorld.width*zoom - canvas.width/2`
  - 删除"玩家在屏幕内"相关断言
  - 回归:旧断言"玩家被甩出屏幕"对应的 pan 值不再被夹

### Hook 单测(`useViewportGestures.test.ts`, jsdom)

- 仿真 2 个 pointer 同时 down → move,断言 `panRef` / `zoomRef` 终值
  满足 `zoomAroundPoint` 公式
- 仿真 1 指 drag,断言 `panRef` 变化 + 不越出 `clampPan` 区间
- 仿真 dblclick → `recenter` → refs 都归零
- 调 `setZoom(2)` / `recenter()` / `resetPan()` → 验证 ref 终值
- 仿真 `wheel` 事件,断言 zoom 朝正确方向 + pan 用 mousePos 补偿
- `enabled: false` → 不挂事件,refs 保持 0/1

### MazeCanvas 集成测试(`MazeCanvas.test.tsx`)

- 现有 "玩家移动后 redraw 不再带旧 pan" 这条改写为:
  - pan 变化后玩家走一步,redraw 的 transform 中 pan 仍然存在
    (玩家视觉偏移)
- 新增:
  - 玩家移动时,player 可出屏幕(pan 不归零)
  - 用户 zoom 变化后,redraw 的 transform scale 反映 zoom
  - props 传入 panRef / zoomRef 后,redraw 立刻使用(不再内部镜像)

### 手测脚本

- Mobile (iPhone Safari 模拟器):
  - 拖拽 → 玩家出屏幕 → 看不到角色
  - 双指捏合放大 → 玩家附近 2-3 格填满屏幕
  - 双指捏合缩小 → 14 格可见
  - 点 "回中" → 玩家回中心,zoom=1
  - 点 "重新开始" → 玩家回中心,zoom 不动
  - 切关卡 → pan/zoom 全重置
  - 双击画布 → 同点 "回中"
- Desktop:
  - 滚轮缩放 + 拖拽 + 按钮都工作
  - 切换桌面/移动 viewport 模式 → cameraEnabled 切换正确

## Error Handling

- `setPointerCapture` / `hasPointerCapture` 缺失时跳过(沿用现有
  `MazeCanvas` 的兼容写法,jsdom 不实现)
- 触摸事件 `e.preventDefault()` 包在 try/catch(避免被动监听器抛错)
- `wheel` 用 `passive: false` 监听,内部 `preventDefault()` 阻止页面缩放
- `clampZoom` 接受 `NaN` 时返回 `1`(防御,不应该发生)
- hook unmount 时清掉所有事件监听(避免 HMR 残留)

## Migration & Rollout

- 现有 `MazeCanvas` 测试必须更新 — 旧 "玩家移动后 pan 归零" 期望
  翻转
- 不删 `viewport.ts` 的旧 `clampPan` "player in screen" 分支前要
  grep 全文确认无其他调用方 — 当前只有 `MazeCanvas.tsx` 用,但
  `MazeCanvas.test.tsx` 间接覆盖
- 一次 PR 包含:
  1. `viewport.ts` 纯函数 + 测试
  2. `useViewportGestures` hook + 测试
  3. `MazeCanvas` 改 prop-driven + 测试更新
  4. `Hud` 按钮 + 移动端布局
  5. `App.tsx` 接线
- 不分阶段 — 改的是渲染层一块,内核零侵入,行为向后兼容(桌面
  + 小迷宫走相同路径)

## Open Questions

无。已跟用户对齐所有产品决策。
