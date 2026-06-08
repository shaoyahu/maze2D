# maze2D ── 技术文档(实现回顾)

> 本文档面向**维护者**,不是新成员入门。
> 描述实现过程中**真正卡过的点**和**最终采用的解法**,以及为什么其他方案不行。
> 架构骨架回顾见 [PLAN.md](./PLAN.md),项目约束见 [CLAUDE.md](../CLAUDE.md)。

---

## 目录

- [1. 架构骨架(快速回顾)](#1-架构骨架快速回顾)
- [2. 重难点与解决方案](#2-重难点与解决方案)
  - 2.1 [纯内核边界 `src/game/` 零外部依赖](#21-纯内核边界-srcgame-零外部依赖)
  - 2.2 [严格 TypeScript 三件套的代价与收益](#22-严格-typescript-三件套的代价与收益)
  - 2.3 [不可变数据 ── Maze / Player 全程只读](#23-不可变数据--maze--player-全程只读)
  - 2.4 [首帧主题正确 ── `useLayoutEffect` 里写 + 读 CSS 变量](#24-首帧主题正确--uselayouteffect-里写--读-css-变量)
  - 2.5 [输入 ref 模式 + 游戏循环轮询](#25-输入-ref-模式--游戏循环轮询)
  - 2.6 [离屏墙缓存 + 主题失效](#26-离屏墙缓存--主题失效)
  - 2.7 [DPR 与离屏画布的反变换](#27-dpr-与离屏画布的反变换)
  - 2.8 [相机几何 ── 纯函数层 `viewport.ts`](#28-相机几何--纯函数层-viewportts)
  - 2.9 [Viewport 引用稳定性 bug 修复](#29-viewport-引用稳定性-bug-修复)
  - 2.10 [虚拟摇杆:死区 + 滞后](#210-虚拟摇杆死区--滞后)
  - 2.11 [Pointer capture 残留 ── React 19 StrictMode + HMR](#211-pointer-capture-残留--react-19-strictmode--hmr)
  - 2.12 [Tween 平滑过渡 + 撞墙不改方向](#212-tween-平滑过渡--撞墙不改方向)
  - 2.13 [持久化 schema v1 → v2 迁移](#213-持久化-schema-v1--v2-迁移)
  - 2.14 [多源输入聚合 `aggregateInput`](#214-多源输入聚合-aggregateinput)
  - 2.15 [生成算法正确性 ── BFS 当预言机](#215-生成算法正确性--bfs-当预言机)
  - 2.16 [Wall 位标志布局与邻居运算](#216-wall-位标志布局与邻居运算)
- [3. 性能策略](#3-性能策略)
- [4. 可访问性](#4-可访问性)
- [5. 测试策略与覆盖现状](#5-测试策略与覆盖现状)
- [6. 已知局限与不做的事](#6-已知局限与不做的事)
- [7. 复盘 ── 哪些决定事后看来是对的](#7-复盘--哪些决定事后看来是对的)

---

## 1. 架构骨架(快速回顾)

`maze2D` 是一个**纯内核 + 薄渲染层**的 2D 迷宫游戏:

- **`src/game/`**(纯 TS,无 React / DOM / Canvas):迷宫生成、玩家移动、BFS、关卡定义、种子 PRNG。
- **`src/app/`**(React 装配):Zustand stores、设置持久化、视口模式 hook。
- **`src/render/`**(Canvas + React):`<canvas>` 宿主、墙缓存、玩家绘制、相机变换、HUD、调试覆盖层。
- **`src/input/`**(输入抽象):`InputSource` 接口,键盘 / 摇杆 / D-pad 三种实现,`aggregateInput` 多源合并。
- **`src/util/`**:a11y 工具(尊重 `prefers-reduced-motion`)、震动反馈(同样尊重 reduced motion)。

游戏循环是 RAF + ref:`App` 启动一次 `startGameLoop`,循环每帧从 `getInput()` 闭包**重读**两个 ref(键盘源 + MovePad 源),`aggregateInput` 合并后传给 `step`,最后 `repaint`。

---

## 2. 重难点与解决方案

### 2.1 纯内核边界 `src/game/` 零外部依赖

**难点**:`src/game/` 是项目里复用价值最高的部分 ── 它应该能跑在 React Native、Node CLI、Web Worker、纯 Node 单元测试里。但 React 太好用了,稍微一不留神就把 `useEffect` 或 `document.createElement` 写进来,把"纯"两个字破掉。

**解法**:

1. **`tsconfig` 强制路径别名**:`@game/*` → `src/game/*`。`src/game/**` 内部不用相对路径,跨目录引用一律走别名。这样在 `import` 行就能一眼看出"谁是谁的消费者"。
2. **Code review 红线**:`src/game/` 出现 `from 'react'`、`from 'react-dom'`、`document.`、`window.`、`HTMLCanvasElement` 等任意一个,PR 拒收。
3. **架构上把"会用到 React/DOM"的需求**全部放到外层 ── 例如设置持久化是 Zustand + localStorage,**不属于** `src/game/`;玩家输入由 `InputSource` 抽象传入,**不属于** `src/game/`。

**复盘**:这个边界**值回票价**。`src/game/` 17 个文件全部走 vitest 单元测试,无 jsdom、无 happy-dom,跑得飞快(冷启 < 1s)。生成器 / 移动 / BFS / 关卡全部纯函数化 ── 反过来,正是因为这层干净,后面加新生成算法(DFS → Prim → Kruskal → Wilson)每加一个都是 ~80 行,不需要碰渲染层一行。

---

### 2.2 严格 TypeScript 三件套的代价与收益

**配置**:
- `strict: true`
- `noUncheckedIndexedAccess: true`
- `exactOptionalPropertyTypes: true`

**难点**:

- `noUncheckedIndexedAccess` 让 `arr[i]` 的类型变成 `T | undefined`,所有读 `Uint8Array` 的地方都要 `as number` 或显式判空。生成算法里大量 `cellWalls[y * width + x]`,每个都要 `as number` cast。**这个 cast 是预期内的、被项目约定接受**(`CLAUDE.md` 明文写出)。
- `exactOptionalPropertyTypes` 区分 `{ foo?: string }` 和 `{ foo: string | undefined }` ── 意思是"`foo` 可以不写"和"写了 `foo: undefined`"是两个类型。可空字段必须显式用 `T | null`,而不能 `T?` + undefined。

**解法**:

- 写一个工具函数 `getCellWalls(walls, x, y): number` 把 `as number` cast 集中在一处(见 `src/game/grid.ts`)。
- 类型 union 用 `const` 数组 + `(typeof X)[number]` 派生,如 `AlgoId = 'dfs' | 'prim' | 'kruskal' | 'wilson'` 来自 `(Object.keys(GENERATORS) as AlgoId[])`。
- 配置持久化层 `isValidSettings` 用窄化守卫逐字段校验 ── 严格 TS 反而让"localStorage 读出来是 `unknown`"这条路有干净写法。

**复盘**:严格 TS 在小项目里"看起来麻烦",但迷宫内核的状态机里**状态转移的合法性**就是靠类型系统堵住的 ── 比如 `Player.facing: Direction` 跟 `Player.cell: Cell` 的关系,纯代码就能在编译期证明某个函数不会返回非法组合。如果用 `any` 兜底,这种保证全没了。

---

### 2.3 不可变数据 ── Maze / Player 全程只读

**难点**:游戏循环每帧都在改 player 位置、可能改 maze(关卡切换)。如果允许原地改 `Maze` / `Player`,离屏墙缓存的键就废了 ── 因为你不知道 `Maze` 还是不是当初那个 `Maze`。

**解法**:

- `Maze` 全部字段 `readonly`,`Player` 字段也都是只读。
- 玩家移动由**纯函数**实现:`attemptMove(state, dir) → state`、`stepTween(state, dt) → state` ── 输入旧 `GameState`,返回**新** `GameState`。
- 切换关卡 = 整个 store 的 `maze` 字段换新对象。离屏墙缓存以"当前 maze 引用"为 key,引用变了 → 整张重建。

**复盘**:配合 [2.6 离屏墙缓存](#26-离屏墙缓存--主题失效)看效果最明显 ── 缓存键可以直接是 `maze` 引用,引用没变就复用,引用变了才重建。不需要写 diff,不需要写 "dirty" 标志位。

---

### 2.4 首帧主题正确 ── `useLayoutEffect` 里写 + 读 CSS 变量

**难点**:

- 主题用 `<html data-theme="light|dark">` + CSS 变量(品牌色 `--player`、`--goal`、`--bg` 等)。
- Canvas 渲染需要把这些 CSS 变量读成具体颜色字符串(`getComputedStyle`)。
- 玩家切主题后,如果按普通套路在 `useEffect` 里"先 setState data-theme → 再 readTheme()",**第一帧**会拿到**旧**主题 ── 因为改 `data-theme` 的 effect 在渲染之后才跑。
- 表现:玩家点了"☀ → ☾"按钮,墙还是浅色一闪,然后下一帧才变深色。**很明显**。

**解法**(`App.tsx:54-67`):

```ts
const [activeTheme, setActiveTheme] = useState<Theme>(() => readTheme())
useLayoutEffect(() => {
  const root = document.documentElement
  if (theme === 'auto') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', theme)
  // 在同一次同步 flush 里"写"+"读",看到的是新主题。
  setActiveTheme(readTheme())
}, [theme])
```

**关键**:
1. `useLayoutEffect` 而非 `useEffect` ── 前者在 paint **之前**同步跑。
2. 在这个 effect 里**先**改 DOM,**再**读 CSS 变量 ── 顺序不能反。
3. 把新主题作为 React state 推下去,让 `MazeCanvas` 用新值重建墙缓存。

**复盘**:这是"渲染后派生状态"的经典坑。React 官方文档专门提了"如果要在 effect 里改 DOM 并读 DOM,放在 `useLayoutEffect` 里",但很少人真碰到这个场景 ── 大多数项目把 CSS 变量都当字符串传给组件。我们这里因为 Canvas 需要 `getComputedStyle` 拿**实际计算值**,正好踩中。

---

### 2.5 输入 ref 模式 + 游戏循环轮询

**难点**:

- 输入事件 60–120Hz,如果让 React state 持有"当前方向",每次按键都触发整树重渲染,RAF 循环看到的 input 还会因为异步更新而漏帧。
- 但同时:`MovePad` 是**条件挂载**的(只在 `viewportMode === 'mobile'` 时渲染)。`KeyboardInput` 在桌面端也可能没就位。
- 旧实现里"`App` 启动 `startGameLoop`,闭包捕获 ref 的 `current`" ── 那个闭包冻结在第一次的值上,后续 ref 变化它看不到。

**解法**(`App.tsx:109-141`):

```ts
useEffect(() => {
  let cancelled = false
  let polls = 0
  const MAX_POLLS = 120

  const start = (): void => {
    if (cancelled) return
    const k = keyboardRef.current
    const j = movePadRef.current?.input
    if (!k || !j) {
      if (++polls >= MAX_POLLS) return
      requestAnimationFrame(start)
      return
    }
    loop = startGameLoop({
      getInput: () => {
        // 每帧重读 ref ── 闭包不再冻结
        const kk = keyboardRef.current
        const jj = movePadRef.current?.input
        if (!kk || !jj) return null
        return aggregateInput([kk, jj])
      },
      getCanvas: () => canvasRef.current,
    })
  }
  start()
  return () => { cancelled = true; loop?.stop() }
}, [keyboardRef])
```

**关键**:

1. **轮询就位**:循环启动时,如果哪个 ref 还没好,推迟到下一帧再试 ── 最多 120 帧(2s)。
2. **`getInput` 闭包每帧重读 ref** ── 即使 `MovePad` 后面被条件挂载/卸载,循环不会"冻结"在第一次拿到的 source 上。
3. **退出干净**:`cancelled` 标志 + `loop?.stop()`,避免 React 19 StrictMode 双挂载导致两次循环并存。

**复盘**:`getInput` 返回 `null` 是循环"等就位"的协议 ── 早一帧拿到 `null` 比"在错的 input 上跑"安全得多。这个模式可以推广到任何"需要等异步资源就位才能启动"的循环。

---

### 2.6 离屏墙缓存 + 主题失效

**难点**:一个大迷宫(50×50)有 ~10,000 段墙,每帧 60Hz 走 `stroke()` 重画 600,000 次,移动端直接掉帧。

**解法**(`src/render/wallCache.ts`):

- 墙 / 地板 / 起点 / 终点在一局游戏里**从不移动** ── 它们可以离线烘焙一次。
- 烘焙到一张 `OffscreenCanvas`(不支持时降级隐藏 `<canvas>`),尺寸 = 整个可见画布的物理像素(`area.width * dpr`, `area.height * dpr`)。
- 每帧 RAF:把离屏位图 `drawImage` 到可见画布(廉价 blit)+ 在它上面再画玩家。
- **缓存键**:`{ maze, area, dpr, theme }` ── 任一变了整张重建。

**坑 ── 主题切换**:

如果只让缓存以"迷宫引用"为键,玩家切主题时墙还是旧色,新主题从第二帧才生效。修法:让 `App` 把 `theme` 显式传进 `MazeCanvas`,`MazeCanvas` 在 `theme` 变化时强制 `useMemo` 重建缓存。

**坑 ── 缓存要包含整个可见画布**:

最早实现里我把缓存尺寸 = 迷宫矩形(不是整个画布),结果 `drawMaze` 用 `(originX, originY)` 偏移后,**迷宫右/下边界外的像素没被烘焙**,主画布 blit 完之后边缘闪现透明 ── 看到后面页面的颜色,体验上像"墙破了洞"。

修法:缓存尺寸 = `area.width × area.height`(整个可见区域),`drawMaze` 的偏移依然交给 layout 提供。同时**先用 `theme.bg` 填满整个位图**,既消除初始透明,又保证切主题时主画布不会闪现旧色。

**复盘**:"离屏缓存看起来高大上,实际坑全在边界" ── 离屏画布的"画"和主画布的"显示"是两个坐标系,任何不一致都会在边缘出问题。

---

### 2.7 DPR 与离屏画布的反变换

**难点**:

- 高分屏(DPR=2 或 3)上,如果 `<canvas>.width` = CSS 宽(比如 400px),画出来的东西**物理上是 400 像素**,被浏览器拉伸到 800 像素宽 ── 模糊。
- 正确做法:`<canvas>.width = CSS 宽 * dpr`,然后用 `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` 把绘制坐标"撤销"回 CSS 像素空间,代码逻辑写 CSS 像素,GPU 自动采样 2x。

**坑 ── 离屏画布要再"反一次"**:

离屏缓存我们设的是 `area.width * dpr` × `area.height * dpr` 物理像素。烘焙时如果直接画 CSS 坐标,内容只占画布左上角 `1/dpr` 的区域。修法:在离屏 `ctx` 上 `setTransform(dpr, 0, 0, dpr, 0, 0)`,这样 `ctx.fillRect(0, 0, area.width, area.height)` 画的就是**整个物理画布**。

**复盘**:这层是"自己再施加一次变换,让自己画的内容铺满整张位图" ── 听起来反直觉,但物理像素空间 = CSS 空间 × dpr,所以"撤销"等于"画 CSS 坐标会自动铺满物理画布"。

---

### 2.8 相机几何 ── 纯函数层 `viewport.ts`

**难点**:移动端玩家希望"看自己附近",需要相机变换(pan + zoom),这套数学有:
- pinch-zoom 锚定手指定点(不能光缩到中心)
- 拖动后要夹紧 pan,让"屏幕至少跟迷宫重叠一格"(不能拖到迷宫外太空)
- "回中"按钮要重置 pan 但保留 zoom

如果把相机状态写进 `MazeCanvas` React 组件里,测试就只能 mount 整个 canvas,既慢又脆。

**解法**(`src/render/viewport.ts`):

把"相机数学"整层抽成**纯函数**:
- `clampZoom(zoom, min, max)` ── 夹紧,NaN → 1
- `zoomAroundPoint(state, anchor, factor, canvas)` ── 锚定缩放
- `clampPan(pan, playerWorld, zoom, canvas, mazeWorld)` ── 拖动夹紧
- `recenterPan(...)` ── 回中
- `playerWorldCenter(player, cellSize)` ── 玩家视觉中心
- `computeZoom(layout, area, nearCells)` ── "近看 7 格"的 zoom 计算

**关键推导**(`clampPan` 注释里写明了):

> 屏幕左 worldX = `playerWorld.x - panX/zoom - canvasW/(2*zoom)`,
> 屏幕右 worldX = `playerWorld.x - panX/zoom + canvasW/(2*zoom)`。
> "屏幕跟迷宫重叠" = `屏幕左 ≤ mazeWorld.width AND 屏幕右 ≥ 0`。
> 化简得 `edgeMinX = playerWorld.x*zoom - mazeWorld.width*zoom - canvasW/2`,
> `edgeMaxX = playerWorld.x*zoom + canvasW/2`(x 轴;y 轴同构)。
> 区间宽度 = `mazeWorld.width*zoom + canvasW`,恒 ≥ canvasW > 0,始终非空
> ── 不再需要"玩家在屏幕内"兜底。玩家可以完全出屏幕。

**复盘**:`viewport.ts` 90 行,纯函数,无 React/DOM 依赖,`viewport.test.ts` 30+ 测试覆盖。这层是项目里**最值得花的可测试性投资** ── 之后所有跟"屏幕怎么映射到迷宫"相关的 bug,都是改这一层加一个测试,不动 React 树。

---

### 2.9 Viewport 引用稳定性 bug 修复

**难点**(刚修,提交 `b65a5ff`):

`useViewportGestures` 之前是:

```ts
return { canvasRef, panRef, zoomRef, setZoom, recenter, resetPan }
```

每次渲染返回**新对象字面量**。`App` 里的:

```ts
useEffect(() => { viewport.recenter() }, [maze, viewport])
```

`viewport` 引用每次渲染都变,即使 `maze` 没变,这个 effect 也会重跑 ── `recenter()` 把 `zoomRef.current` 重置成 1。表现:玩家每走一步(moves + 1,store 触发 App 重渲染),zoom 就被"回中"回 1。

**解法**:

把 hook 返回值用 `useMemo` 包裹:

```ts
return useMemo(
  () => ({ canvasRef, panRef, zoomRef, setZoom, recenter, resetPan }),
  [canvasRef, panRef, zoomRef, setZoom, recenter, resetPan],
)
```

`useViewportGestures.test.tsx` 加 2 条回归测试锁死:
- 多次 re-render,hook 返回的对象引用保持不变
- `recenter` / `resetPan` / `setZoom` 三个回调引用也保持稳定

**复盘**:React hook 返回"看似纯对象"的 pattern,**稳定性**是契约的一部分。下次写自定义 hook 应该把它当 TypeScript 编译期约束来想 ── "我的返回值引用在依赖没变时一定不变"。

---

### 2.10 虚拟摇杆:死区 + 滞后

**难点**(`src/input/joystickInput.ts`):

- 触屏摇杆是连续模拟量,但玩家需要离散 4 方向。直接"向量归一化取整"会出现:
  - **居中抖动**:手指放在中心点附近,微抖动被读成方向。
  - **斜向跳变**:从 N 摇到 E 的过程中,在 45° 角来回跳。
  - **N-W 反复**:在 NW 角来回晃,玩家在两个方向之间"抽搐"。

**解法**(`joystickDirection` 纯函数):

1. **死区**:`mag = sqrt(dx² + dy²)`,低于 `deadzone`(默认 0.25 = 半径 25%)直接返回 `null`。
2. **轴吸附**:比较 `|dx|` vs `|dy|`,大的那个胜出,归约成 4 方向之一。
3. **滞后**:切换方向时,新方向的轴投影必须至少是当前方向的 `hysteresisRatio` 倍(默认 1.5×)才能接管。计算方法是把向量**投影**到当前 / 新方向的轴上比强度。

**关键 ── 纯函数 / DOM 粘合分离**:

`joystickDirection(dx, dy, current, config) → Direction | null` 是纯函数,可在单元测试里喂任意坐标(无需 jsdom)。`createJoystickInput(el, config, callbacks)` 才是 DOM 粘合层 ── 监听 pointer 事件、调用 `setPointerCapture`、算 `computeOffset`、调 `joystickDirection`。

这样**核心算法** 100% 覆盖,DOM 粘合层只测 "挂上事件 + release 后 read() 返回 null" 这种胶水逻辑。

**复盘**:"把决策抽成纯函数"是输入层最重要的可测试性投资。摇杆几何 + 死区 + 滞后 50 行纯函数,30 个测试覆盖 ── 比把 200 行含 pointer 事件的代码 mount 到 jsdom 里快 10 倍,稳 10 倍。

---

### 2.11 Pointer capture 残留 ── React 19 StrictMode + HMR

**难点**:

- 摇杆用 `setPointerCapture` 跟着手指出元素范围继续接收 `pointermove` / `pointerup`。
- React 19 StrictMode **开发态会双挂载**同一组件(挂 → 卸载 → 重挂),同时 Vite HMR 可能热替换模块而不卸载组件。
- 结果:第一次挂载的 `setPointerCapture` 还在元素上残留,新一次挂载的 `setPointerCapture` 可能抛 `InvalidStateError` ── 或者更糟,捕获指向旧 listener,新 listener 收不到 `pointerup`,摇杆永久"卡住"。

**解法**(`joystickInput.ts:124-141`):

```ts
const release = () => {
  if (pointerId !== null) {
    try { el.releasePointerCapture(pointerId) } catch { /* 已被释放 */ }
  }
  active = false
  pointerId = null
  // ...
}
```

**关键**:
1. **先 release 再 set**:`setPointerCapture` 套 `try/catch`,已捕获则吞掉异常。
2. **release 也套 `try/catch`**:浏览器可能在 `pointerup` 之前已经自动 release,这时再调 `releasePointerCapture` 会抛。
3. **`destroy()` 显式移除所有 listener** ── HMR/StrictMode 卸载时跑一次,不留垃圾。

**复盘**:"事件监听器 + 浏览器原生状态(capture/focus/scroll)残留" 是 React StrictMode + HMR 下最容易踩的雷区。原则:**所有"附着到 DOM 上、又在 JS 侧持有引用"的状态,组件 unmount 时必须显式清掉**。

---

### 2.12 Tween 平滑过渡 + 撞墙不改方向

**难点**:

- 摇杆是连续模拟量,玩家希望摇一下就"流畅地走到下一格",而不是"瞬间瞬移"。
- 但如果在 tween 中途接受新方向(比如摇到一半改方向),玩家会"穿墙" ── tween 是从 cell A 到 cell B 的视觉过渡,游戏逻辑只在到达时检查能否通过;中途改方向等于"瞬移到新方向下一格的视觉位置,再检查穿墙"。
- "持续按摇杆 → 持续行走"要满足:摇杆持续朝一个方向,玩家走完一格自动继续走下一格,**不能等玩家松手再按**。

**解法**(`src/game/movement.ts`):

- `attemptMove(state, dir) → state` 是**纯函数**:输入旧 state 和方向,返回新 state 或原 state(撞墙)。`Player` 在 `tween` 中则 `attemptMove` 直接返回原 state(忽略输入)。
- `stepTween(state, dt) → state` 推进 tween,到达后清空 `tween` 字段。
- 游戏循环每帧先 `stepTween`(如有)→ 再 `attemptMove`(若无 tween 且有输入)。
- 这两个都是**纯函数**,`movement.test.ts` 穷举 3×3 迷宫 × 4 方向 × 有墙/无墙。

**`prefers-reduced-motion` 尊重**:

- 检测系统偏好,`stepTween` 把 tween 长度设成 0 ── 玩家瞬移。
- `tryVibrate` 在 reduced motion 下静默。

**复盘**:"tween 中不接受新输入"是把"游戏逻辑离散步进"和"视觉平滑过渡"分开的关键。如果允许 tween 中改方向,要么得接受"穿墙"bug,要么得在 tween 期间做 1/0 逻辑移动 ── 复杂度爆炸。

---

### 2.13 持久化 schema v1 → v2 迁移

**难点**:

- 用户偏好(算法 / 主题 / 尺寸 / 关卡)存在 `localStorage` 的 `maze2d:settings` 键下。
- 加移动方式设置(`moveMode: 'joystick' | 'keys'`)后,旧用户的 localStorage 里没这个字段。
- 旧策略 "读到就 spread 进 store" 会让 `moveMode` 是 `undefined`,运行时炸。
- 新策略 "硬读 + 缺字段填默认" 又会让旧用户**保留旧主题但失去新字段** ── 体验奇怪。

**解法**(`src/app/store/settings.ts`):

1. **Schema 版本号**:`PersistedSettings.version: 2`,常量 `SETTINGS_VERSION = 2 as const`。
2. **缺版本 / 版本不匹配 → 整份回落 `DEFAULT_SETTINGS`**,不尝试 "patch 缺字段" ── 简单可靠,代价是用户**重选一次主题/算法**,但对一个轻量偏好来说完全可接受。
3. **`isValidSettings(x): x is PersistedSettings`** 用类型守卫逐字段校验(包括 `version` 字面量匹配),任何字段畸形都视为整份失效。
4. **写时永远带 `version`**:让 `loadSettings` 永远能识别"这是哪个时代的 payload"。
5. **投影**:`loadSettings` 显式 `return { version, algorithm, theme, ..., moveMode: parsed.moveMode }`,不让 payload 里多余/未知 key 漏进运行时。

**测试**:
- `settings.test.ts` 6+ 个测试覆盖"v1 负载回落默认 / v2 完整负载 / 缺字段 / 畸形 JSON / 配额超限"。
- `settingsStore.test.ts` 直接测 "调 `setMoveMode` 之后 localStorage 真的被改写"。

**复盘**:"版本号 + 整份回落"比"逐字段迁移"省心得多 ── 前提是**唯一真值在 store 里,持久化只是缓存**。如果用户数据是"成就 / 解锁"那种不可丢的,就要写真正的迁移函数。这里是偏好,丢了能重选,简单方案胜出。

---

### 2.14 多源输入聚合 `aggregateInput`

**难点**:

- 桌面端用键盘,移动端用摇杆,**双源都可能存在**(iPad 接键盘、移动端开发者工具模拟键盘)。
- 不能"键盘优先"或"摇杆优先"硬编码 ── 玩家想用哪个就该用哪个。
- 但同一帧内两个源都给方向会冲突。

**解法**(`src/input/aggregateInput.ts`):

```ts
export function aggregateInput(sources: InputSource[]): InputSource {
  return {
    read(): Direction | null {
      for (const s of sources) {
        const d = s.read()
        if (d !== null) return d   // first-non-null
      }
      return null
    },
    destroy(): void {
      for (const s of sources) s.destroy()
    },
  }
}
```

**关键**:
1. **first-non-null wins**:源数组顺序有意义,前面的"先说话"。
2. **destroy 全部调用**:聚合源自己的 `destroy()` 把所有子源都释放,不留泄漏。
3. **无状态**:`aggregateInput` 本身只是组合子,没有内部状态 ── 每帧重新调用 `read()` 没事,每帧重造也零开销。

**D-pad / 摇杆双模式**:`MovePad` 内部根据 `mode` prop 渲染摇杆或 4 键,挂到同一个 `InputSource` ref 上。HUD 切换 `moveMode` 时,`MovePad` 用 `key` 触发完全重挂(同时正确 destroy 旧 source,挂新 source)── `App` 拿到的 `movePadRef.current.input` 引用变了,但因为 `getInput` 闭包**每帧重读 ref**(见 [2.5](#25-输入-ref-模式--游戏循环轮询)),循环不需要重启。

**复盘**:"聚合子是 stateless 的"是关键 ── 把它写得有状态反而要处理 destroy 时机、ref 计数等等。简单的"每帧从头读"既符合 React 思维(单向数据流),又比"事件回调同步状态"更易测。

---

### 2.15 生成算法正确性 ── BFS 当预言机

**难点**:

- 4 个生成算法(DFS / Prim / Kruskal / Wilson)的正确性靠什么保证?
- 单元测试 "生成出来的迷宫能跑" 不够 ── 容易漏掉"边界墙没封"、"起点不可达"、"有环"等微妙 bug。

**解法**:

- **`src/game/pathfinding.ts` 是 BFS 纯函数** ── 输入 `Maze` + 起点,返回所有可达 cell 集合,以及"到每个 cell 的最短距离"。**这条 BFS 是测试预言机,不是 UI 功能** ── UI 永远不调用它。
- **属性测试**(fast-check,见 `src/game/generators/*.test.ts`):
  1. 任意 `(seed, w, h)`,从 `(0, 0)` BFS 可达**全部** cell ── 检验"迷宫是连通的"
  2. 任意迷宫,相邻开放通道恰好 = cell 数 - 1(无环 + 连通 = 树)
  3. 任意迷宫,外围 cell 的对应外侧墙完整
  4. 同 `(seed, w, h, algo)` 两次生成结果 deep equal ── 检验"种子 PRNG 真随机但可复现"
  5. 不同 seed 至少一个 cell 墙位不同
  6. `attemptMove` 不会跨墙

**复盘**:"把核心算法暴露成纯函数 + 让属性测试用 BFS 当 oracle"是这种"看起来对就行"的项目里**最值得花的测试投资**。每加一个新算法,只要写"算法函数 + 一份标准属性测试"两步,正确性就锁死。手动目视 4×4 迷宫看不出 Wilson 算法的回环擦除有没有漏 cell,属性测试一秒钟出结果。

---

### 2.16 Wall 位标志布局与邻居运算

**难点**(`src/game/grid.ts`):

- 迷宫存成 `Uint8Array`,每个 cell 一字节,**4 bit 表示 4 方向是否有墙**(N=1, E=2, S=4, W=8)。
- 邻居运算 "从 (x, y) 朝 N 走一格到 (x, y-1),需要 (x, y) 的 N 墙**和** (x, y-1) 的 S 墙**都为 0**" ── 双墙校验,漏一边就穿墙。
- 边界情况:row-major 索引 `i = y * width + x`,`Uint8Array[i]` 在 `noUncheckedIndexedAccess` 下是 `number | undefined`,每个读都要 `as number` cast。

**解法**:

- `hasWall(walls, x, y, dir)` 集中处理"读 + 边界 + 位运算",返回 `boolean`。
- `getCellWalls(walls, x, y)` 返回 `number`,是其他 wall 函数的"基础读"。
- 邻居函数 `canMove(walls, w, h, x, y, dir)` 集中做"双墙校验",`movement.ts` 调它。
- `as number` cast 在 `grid.ts` 集中,调用方不写 cast ── 减少"哪个地方有 cast"的认知负担。

**位运算例子**:

```ts
// 写墙
walls[i] |= dirToBit(dir)  as number
// 读墙
(walls[i]! & dirToBit(dir)) !== 0
```

**复盘**:"位标志 + 紧凑数组"对内存友好(50×50 = 2500 字节),运算也快 ── 但**前提是封装到位**。如果让 4 处代码各自 `walls[y*w+x] & 0b0010`,将来要把 4 比特升级成 8 比特就要改 4 处。集中在 `grid.ts` 一层后,所有调用方都不用动。

---

## 3. 性能策略

- **离屏墙缓存**:墙/地板/起点/终点每局烘焙一次,每帧 blit 一次。
- **输入走 ref**:60–120Hz 事件不触发 React 重渲染,RAF 直接读 `InputSource.read()`。
- **`getInput` 闭包每帧重读 ref**:虽然每帧多读两个 ref,但比"输入用 state 触发整树重渲染"省得多。
- **resize 处理**:`ResizeObserver` + `visualViewport.resize` 在挂载 / resize / 方向变化三处都触发,canvas 物理尺寸 = CSS × DPR。
- **DPR 撤销**:`ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`,代码写 CSS 像素,GPU 采样放大。
- **Bundle size**:Vite 生产构建 ≈ 219 KB JS / 7 KB CSS(gzip 70 / 1.9 KB),无运行时依赖外露(react / react-dom / zustand 三个)。

---

## 4. 可访问性

- **44px 触控目标**:HUD 按钮 `.hud-btn` `min-height: 44px`,移动端所有按钮满足 WCAG / Apple HIG 下限。
- **`prefers-reduced-motion`**:`a11y.ts` 检测系统偏好,`movement.ts` 的 tween 长度设 0,`haptics.ts` 的 `tryVibrate` 静默。
- **`safe-area-inset-*`**:HUD 和 MovePad 用 `env(safe-area-inset-top/bottom/left)`,iPhone 刘海 / Home Indicator 不挡。
- **ARIA**:
  - HUD `role="toolbar" aria-label="迷宫控制"`,`aria-live="polite"` 在步数计数上
  - 摇杆 `role="application"`(自定义手势需要),`aria-label` 反映当前移动方式
  - 4 键 D-pad 用 `aria-hidden` 标记方向符号
  - 胜利条幅 `role="status" aria-live="polite"`,Next 按钮自动 focus,`Esc` 推进
- **键盘完全可达**:桌面端用方向键 / WASD,所有 HUD 控件用 Tab 焦点 + 屏幕阅读器标签。

---

## 5. 测试策略与覆盖现状

- **现状**:27 个测试文件,256 个测试,`npm test` < 4s 跑完。
- **单元测试**(Vitest,jsdom):
  - `src/game/generators/*`:每个算法单元 + 属性测试
  - `src/game/movement.test.ts`:`attemptMove` / `stepTween` 穷举 3×3 × 4 方向 × 有墙/无墙
  - `src/game/pathfinding.test.ts`:BFS 各种拓扑
  - `src/game/rng.test.ts`:mulberry32 同种子同序列
  - `src/game/levels.test.ts`:手工布局校验 S / G 标记
  - `src/input/joystickInput.test.ts`:死区 / 滞后 / 跨象限
  - `src/input/dpadInput.test.ts`:4 键 D-pad
  - `src/render/wallCache.test.ts` / `mazeRenderer.test.ts` / `viewport.test.ts` / `gameLoop.test.ts`
  - `src/util/a11y.test.ts` / `haptics.test.ts`
  - `src/app/store/settings.test.ts` / `settingsStore.test.ts` / `useViewportMode.test.ts`
  - `src/app/hooks/useViewportGestures.test.tsx`(回归测试)
  - `src/render/MovePad.test.tsx` / `Hud.test.tsx` / `MazeCanvas.test.tsx`
  - `src/render/HudMovePad.integration.test.tsx`(集成测试,覆盖 "HUD 切移动方式 → MovePad 重挂 → input 可读")

- **属性测试**(fast-check):见 [2.15](#215-生成算法正确性--bfs-当预言机)。
- **E2E**(Playwright,仅 chromium):`e2e/mobile-viewport.spec.ts` 覆盖 iPhone 12/13/14 viewport 下"HUD 放大 / 回中按钮触发 `data-user-zoom` 变化"。
- **不测**:Canvas 像素输出(脆弱低价值)、RAF 时序(测纯 step 函数,loop 只是胶水)、DOM 触摸事件管线(用纯函数 `joystickDirection` 解耦测试)。

**复盘**:测试覆盖率对**纯内核**层是强约束(80%+),对 UI 层不强求 ── UI 改起来快,关键业务逻辑(生成、移动、关卡、配置持久化)被强约束保护。E2E 只在最有价值的端到端路径(移动 viewport × 相机按钮)有,不追求广覆盖。

---

## 6. 已知局限与不做的事

- **E2E 只 chromium**:`playwright.config.ts` 故意只装 chromium,节省下载时间。Firefox / WebKit 路径理论上能跑(没特殊 API),但 CI 跑不快。
- **localStorage 隐私模式**:`saveSettings` 套 `try/catch`,配额超限或存储被禁用时静默失败 ── UI 照常工作,只是丢持久化。
- **无 PWA / Service Worker / 离线**:`PLAN.md` 明确排除。
- **无 i18n**:UI 文案中文 + 英文常量,但 i18n 框架没接。
- **无路由**:单页,菜单用 modal(目前还没 modal,HUD 直接放)。
- **无最佳成绩持久化**:步数 / 时间只在当前会话显示,刷新归零。
- **无触屏画线 / 第一人称伪 3D**:立项时排除。
- **离线 / Service Worker / 图标 / manifest**:不做。
- **生成算法只有 4 种**:DFS / Prim / Kruskal / Wilson 已经够"对比风格",加更多收益递减。
- **关卡只有 3 个手工 + procedural + endless**:再多就是内容工作,不是技术工作。

---

## 7. 复盘 ── 哪些决定事后看来是对的

- **纯内核边界**:`src/game/` 不可 import React/DOM/Canvas。这个边界值回票价 ── 17 个内核文件 100% 纯函数化,测试 < 4s 跑完,加新算法/新关卡零成本。
- **离屏墙缓存**:`OffscreenCanvas` + 主题失效规则。墙从不移动,这层缓存把"每秒重画 600,000 段线"压到"每秒 1 次 blit"。
- **输入 ref 模式 + RAF 轮询就位**:`getInput` 闭包每帧重读 ref,循环不重启,MovePad 条件挂载/卸载不卡输入。
- **`useLayoutEffect` 里写 + 读 CSS 变量**:首帧主题正确,无闪烁。
- **JoystickGeometry 纯函数分离**:摇杆核心算法 50 行 + 30 测试,DOM 粘合 150 行只测胶水。
- **`useViewportGestures` 用 `useMemo` 包裹返回值 + 2 条回归测试**:挡掉"hook 返回值引用不稳"这种 React 经典坑。
- **持久化 schema v2 + 整份回落**:`isValidSettings` + 版本号字面量匹配,加新字段只需 `+1 version` + 改默认值。
- **路径别名 `@game/*`**:跨目录引用一眼看出"消费者 vs 内核"关系。
- **测试与源码同位**(`foo.ts` ↔ `foo.test.ts`):改一个文件就能看到旁边的测试,鼓励写测试。

---

**最近一次更新**:见 git log ── `c2d2cef`(归档本 plan 文档)、`b65a5ff`(viewport 引用稳定性 bug 修复)、`a2c9ea7`(清理 dpadInput 残留类型)。
