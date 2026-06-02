# 2D 迷宫游戏 — 实现计划

## Context

从零搭建一个 Vite + React + TypeScript 的 2D 迷宫**可玩**游戏,目标桌面浏览器与移动端浏览器。

仓库 `/Users/bytedance/code/self/maze2D/` 当前仅含 `CLAUDE.md`(已存在的项目约束)与 `.git/`,没有任何源码。

**CLAUDE.md 中"generate + solve + visualize"的目标被调整**:
- 保留:maze 生成、浏览器渲染、关卡。
- 替换:自动求解(`BFS`/`A*`)→ 玩家亲手游玩。
- 替换:HTML+TS+Canvas(无框架)→ **Vite + React + TypeScript**(用户已明确指定)。

**确认的需求(来自讨论)**:
- 玩法:**俯视瓦片移动**,玩家一格一格走过迷宫。
- 移动端输入:**虚拟摇杆**(持续方向 → 持续行走,撞墙停)。
- 渲染:**Canvas 绘制迷宫与玩家,React 组件绘制 HUD/UI**。
- MVP 特性:**多生成算法切换**(DFS / Prim / Kruskal / Wilson)+ **关卡系统**(多关递进 / 程序生成)。
- 视觉:**现代极简**,支持深 / 浅主题。
- **不做**:PWA、自动求解器(内核中保留 BFS 仅供测试预言)、音频、社交分享。
- 部署:普通静态网页。

预期成果:一个可在桌面和手机浏览器中跑的迷宫游戏,多算法生成、多关递进、摇杆控制、深浅主题。

---

## 关键架构决策

| 决策 | 选型 | 理由 |
|---|---|---|
| 项目脚手架 | `npm create vite@latest . -- --template react-ts` | Vite 原生,最快 HMR,与 Vitest 无缝 |
| 状态管理 | **Zustand**(轻量)+ React Context(主题) | 游戏状态需在 RAF 循环与 React 组件之间共享,Zustand 的 `getState()` 模式天然适配 |
| 渲染层 | Canvas + 离屏缓存(迷宫墙)+ 实时绘制(玩家) | 迷宫墙每个 cell 4 墙,大迷宫每秒数千次绘制毫无必要;缓存一次 `drawImage` 即可 |
| 移动语义 | **持续按摇杆 → 持续行走(cell-by-cell 平滑过渡)** | 摇杆是连续模拟量,映射为离散点击不自然;tween 中途不能改方向以避免"穿墙" |
| 输入层 | 单一 `InputSource` ref(键盘 + 摇杆写入),RAF 循环读取 | 输入事件 60–120Hz,不应触发 React 重渲染;ref 解耦输入与渲染 |
| 测试 | **Vitest + fast-check** | 纯游戏逻辑可无 DOM 测试;fast-check 做属性测试断言"任意迷宫任意起点可达全部格" |
| 类型严格度 | `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` | 内核代码是最高复用价值部分,最严的标准最划算 |
| 路径别名 | `@game/*` → `src/game/*` | 让 `src/game/` 的纯内核对调用方透明,未来若做 React Native 移植可直接复用 |
| 算法正确性保障 | 属性测试当"预言机" | 比人工目视更可靠;4 个算法 × 1000 随机种子覆盖几乎所有边界 |

**注:** "moves 计数 + 计时"在 HUD 中**默认显示但极简**(不存最佳成绩),因用户未选进 MVP 但实现成本极低且提升游戏感。如不需要可在 Phase 8 移除。

---

## 项目结构

```
maze2D/
├── index.html
├── package.json
├── tsconfig.json                # strict + noUncheckedIndexedAccess
├── vite.config.ts
├── vitest.config.ts
├── public/
│   └── favicon.svg
├── src/
│   ├── main.tsx
│   ├── app/                      # 应用层 React 装配
│   │   ├── App.tsx
│   │   ├── theme/
│   │   │   ├── ThemeProvider.tsx
│   │   │   ├── tokens.ts
│   │   │   └── useTheme.ts
│   │   └── store/
│   │       ├── gameStore.ts      # Zustand
│   │       └── inputStore.ts     # ref-based input source
│   ├── game/                     # 【纯内核】无 React / 无 DOM / 无 Canvas
│   │   ├── types.ts              # Maze, Cell, Wall, Direction, Player, GameState
│   │   ├── rng.ts                # mulberry32 种子 PRNG
│   │   ├── grid.ts               # 邻居、越界、墙位运算
│   │   ├── movement.ts           # attemptMove(state, dir) -> state
│   │   ├── pathfinding.ts        # BFS(仅测试 / 调试用,不暴露 UI)
│   │   ├── generators/
│   │   │   ├── index.ts          # GeneratorRegistry
│   │   │   ├── dfs.ts
│   │   │   ├── prim.ts
│   │   │   ├── kruskal.ts
│   │   │   └── wilson.ts
│   │   ├── levels/
│   │   │   ├── types.ts
│   │   │   ├── predefined.ts     # 内置 3–5 个关卡
│   │   │   ├── procedural.ts     # buildLevel(def, seed) -> GameState
│   │   │   └── progression.ts    # 解锁逻辑
│   │   └── config.ts             # 速度常量等
│   ├── render/                   # Canvas + RAF
│   │   ├── MazeCanvas.tsx        # React 包装 <canvas>
│   │   ├── mazeRenderer.ts       # 墙缓存
│   │   ├── playerRenderer.ts
│   │   └── gameLoop.ts           # RAF tick 驱动
│   ├── input/
│   │   ├── useKeyboardInput.ts
│   │   ├── useTouchJoystick.ts
│   │   ├── Joystick.tsx          # 视觉组件
│   │   └── joystickGeometry.ts   # 向量 → 4 方向(含死区/迟滞)
│   ├── ui/                       # HUD
│   │   ├── HUD.tsx
│   │   ├── AlgorithmPicker.tsx
│   │   ├── LevelPicker.tsx
│   │   ├── ThemeToggle.tsx
│   │   └── WinOverlay.tsx
│   └── styles/
│       ├── reset.css
│       └── app.css               # CSS 变量驱动主题
└── tests/                        # 与源码同级的 *.test.ts
    └── game/
        ├── property/             # fast-check 属性测试
        └── generators/
```

**关键边界**:`src/game/` 零 React / DOM / Canvas 引用。这是测试友好与未来可移植的根基。

---

## 核心数据模型

```ts
// src/game/types.ts

// 位标志墙(4 比特),存于 Uint8Array,紧凑且运算快
export const enum Wall { None=0, N=1, E=2, S=4, W=8, All=0b1111 }
export type Direction = 'N' | 'E' | 'S' | 'W';

export interface Cell { x: number; y: number }

export interface Maze {
  readonly width: number;
  readonly height: number;
  readonly cellWalls: Uint8Array;  // [y*width + x]
  readonly seed: number;
  readonly algorithm: AlgoId;
  readonly start: Cell;
  readonly goal: Cell;
}

export type AlgoId = 'dfs' | 'prim' | 'kruskal' | 'wilson';

export interface Player {
  cell: Cell;                 // 占据的逻辑格
  visualX: number; visualY: number;  // 浮点视觉坐标
  tween: { from: Cell; to: Cell; t: number; speed: number } | null;
  facing: Direction;
}

export interface GameState {
  maze: Maze;
  player: Player;
  status: 'playing' | 'won';
  moves: number;
  startedAt: number;
}
```

**`Maze` 完全不可变**。切换算法 / 关卡 = 创建新 `Maze`,原对象可继续用于离屏缓存键。

---

## 分阶段实施

每阶段结束都有可运行验证点。测试与实现同步写,不延后。

### Phase 0 — 项目脚手架(半天)
- `npm create vite@latest . -- --template react-ts`
- 装依赖:`zustand`、`vitest`、`fast-check`、`@testing-library/react`、`jsdom`
- 配 `tsconfig.json`(strict 三件套)、ESLint + Prettier
- `package.json` scripts: `dev` / `build` / `test` / `test:watch` / `lint` / `typecheck`
- 空 `<canvas>` 挂载到 App 根,深色背景

**验证**:`npm run dev` 出现空深色画布;`npm test` 绿;`npm run typecheck` 无错。

### Phase 1 — 内核 + DFS(TDD,1 天)
- `types.ts`、`rng.ts`、`grid.ts`
- DFS 生成器
- 单元测试 + fast-check 属性测试:可达性、生成树、外围墙完整、确定性
- **验证**:单元测试全绿;TS 脚本打印 DFS 迷宫

### Phase 2 — 其他三种生成器(1.5 天)
- Prim / Kruskal / Wilson,同 `MazeGeneratorFn = (rng, w, h) => Maze` 签名
- `GeneratorRegistry`
- 每个生成器同样的属性测试

**验证**:4 个算法同 `(seed=42, 10×10)` 各跑一遍均产生有效生成树,单元测试绿。

### Phase 3 — Canvas 迷宫渲染(半天)
- `MazeCanvas.tsx` 挂 `<canvas>`,DPR 处理,resize 处理
- `mazeRenderer.ts` 墙 / 地板 / 起点 / 终点绘制
- 离屏 `OffscreenCanvas` 缓存(不支持时降级到隐藏 canvas)

**验证**:随机生成 30×30 DFS 迷宫,画在深色画布上;切换窗口大小不模糊。

### Phase 4 — 玩家 + 键盘移动(1 天)
- `movement.ts` 纯函数:`attemptMove`、`stepTween`
- `useKeyboardInput.ts` 写入 `InputSource`
- `playerRenderer.ts` 绘制玩家方块 + 朝向
- `gameLoop.ts` RAF 驱动

**验证**:方向键移动玩家,撞墙停;快速连按不穿墙;moves 计数正确。

### Phase 5 — 虚拟摇杆(1.5 天)
- `Joystick.tsx`(Pointer Events,鼠标 + 触屏统一)
- `useTouchJoystick.ts` 写入同一 `InputSource`
- `joystickGeometry.ts` 死区(18%)+ 迟滞 + 4 方向离散化
- 桌面默认隐藏摇杆(`(pointer: fine)`),开发态可强制显示

**验证**:Chrome DevTools 手机模拟下拖摇杆玩家持续走动;释放摇杆撞墙停;摇杆不触发页面滚动 / 缩放。

### Phase 6 — 算法切换 + 主题(1 天)
- `AlgorithmPicker.tsx` HUD 按钮组(键盘可达)
- `ThemeProvider` + `tokens.ts`(`--maze-wall` / `--maze-floor` / `--player` / `--goal`)
- 主题切换:缓存键包含主题,墙离屏缓存重建

**验证**:算法切换即时换图;深 / 浅切换无闪烁;AlgorithmPicker 键盘可达。

### Phase 7 — 关卡系统(1.5 天)
- `LevelDef` 类型 + 3–5 个内置关卡(不同尺寸 / 算法 / 起点终点)
- `procedural.ts`: `buildLevel(def, seed) → GameState`
- `progression.ts` 线性解锁
- `LevelPicker.tsx` + `WinOverlay.tsx`(达终点显示"下一关")

**验证**:完成关卡 → Win 浮层 → 下一关载入不同尺寸 / 算法;刷新页面进度归零(接受 MVP 现状)。

### Phase 8 — 打磨与适配(半天到 1 天)
- 玩家微动画(轻微压扁)、终点脉冲
- `visibilitychange` 暂停时清空输入
- `prefers-reduced-motion` 跳过 tween
- iOS Safari viewport meta + `env(safe-area-inset-*)`
- 生产构建 + Lighthouse 跑分(非 PWA 项通过)

**验证**:桌面 Chrome + iOS Safari 手动过完一个关卡;`npm run build` 干净。

---

## 关键文件清单(实施时优先创建)

| 路径 | 角色 |
|---|---|
| `src/game/types.ts` | 全套类型,是所有其他文件的契约 |
| `src/game/rng.ts` | mulberry32,决定所有"可复现性" |
| `src/game/generators/dfs.ts` | 第一个生成器,作为其他三个的参考实现 |
| `src/game/movement.ts` | 玩家逻辑入口;写好它,其它都是接线 |
| `src/app/store/gameStore.ts` | 状态机,UI 与 RAF 唯一会面处 |
| `src/app/store/inputStore.ts` | 键盘 + 摇杆的统一出口 |
| `src/render/MazeCanvas.tsx` | `<canvas>` 宿主,连接 React 与 RAF |
| `src/render/gameLoop.ts` | 每帧:读输入 → 步进 → 绘制 |
| `src/input/Joystick.tsx` | 移动端关键 UX 部件 |
| `src/input/joystickGeometry.ts` | 摇杆核心算法(纯函数、好测) |

---

## 测试策略

**单元测试**(Vitest):
- 每个生成器:单元 + 属性测试(`fast-check`)
- `attemptMove`:3×3 迷宫上穷举 4 方向 × 有墙 / 无墙
- `joystickGeometry`:向量 → 方向 / 死区 / 迟滞
- `rng.mulberry32`:同种子同序列

**属性测试**(fast-check):
1. 任意 `(seed, w, h)`,从 (0,0) BFS 可达全部 cell
2. 任意迷宫,相邻 cell 之间的开放通道形成生成树(无环、连通)
3. 任意迷宫,外围 cell 对应外侧墙完整
4. 同 `(seed, w, h, algo)` 两次生成结果 deep equal
5. 不同 seed 至少一个 cell 的墙位不同
6. `attemptMove` 不会跨墙

**不测**:
- Canvas 像素输出(脆弱低价值)
- RAF 时序(测纯 step 函数,loop 只是胶水)
- DOM 触摸事件管线(用 `joystickGeometry` 纯函数测试解耦)

**覆盖率目标**:纯内核(`src/game/`)≥ 80%;UI 层不强求。

---

## 验证(端到端)

完成所有阶段后,逐项验证:

1. **构建** — `npm run build` 无错无警告
2. **类型** — `npm run typecheck` 通过
3. **测试** — `npm test` 全绿,覆盖率指标达成
4. **Lint** — `npm run lint` 无错
5. **桌面 Chrome** — 打开 `dist/index.html`(或 dev server),键盘移动、撞墙停、达终点弹窗、切换算法换图
6. **iOS Safari** — 访问同一页面,摇杆控制、主题切换、`100vh` 不被地址栏遮挡
7. **Lighthouse** — Performance ≥ 90,Accessibility ≥ 90(非 PWA 项不参与)

---

## 风险与缓解

| # | 风险 | 缓解 |
|---|---|---|
| 1 | 移动端摇杆抖动 / 卡墙感 | 死区 18%,方向迟滞需跨 35° 才切换,tween 完成后 1 帧 grace;玩家撞墙时加微压扁动画确认输入已收到 |
| 2 | DPR 模糊 / 窗口 resize 失真 | 统一 `resizeCanvas()` 帮手,在挂载 / `ResizeObserver` / `visualViewport.resize` 三处调用;离屏缓存键含 `dpr` |
| 3 | React 18 strict mode 双调用导致 RAF 泄漏 | RAF token 存 ref,cleanup 取消;loop 幂等初始化;用 `useSyncExternalStore` 读 store 防 tearing |
| 4 | Kruskal / Wilson 边界 bug(并查集 / 随机游走擦除) | 属性测试当预言机 + 5×5 同种子四算法可视化对照(开发模式) |
| 5 | iOS Safari 摇杆触发滚动 / 缩放 | 摇杆根元素 `touch-action: none`;`<meta viewport ... maximum-scale=1, user-scalable=no>`;`overscroll-behavior: contain` |

---

## 明确不在范围内

- ❌ PWA / manifest / Service Worker / 图标 / 离线
- ❌ 自动求解器(BFS 内核保留但 UI 不暴露)
- ❌ 多人 / 后端 / 排行榜
- ❌ 音频 / 视频 / 富媒体
- ❌ 国际化 i18n(先中文 + 英文常量即可)
- ❌ 路由(单页,菜单用 modal)
- ❌ 持久化最佳成绩(仅 `localStorage` 存主题与算法偏好)
- ❌ 触屏拖拽画线 / 第一人称伪 3D(已在前置讨论中排除)
- ❌ 关卡编辑器

---

## 估算总工作量

- Phase 0–2(内核 + 4 算法):约 3 天
- Phase 3–5(渲染 + 输入):约 3 天
- Phase 6–8(UI / 关卡 / 打磨):约 3 天
- 总计:约 **9 个工作日**,含 80%+ 内核测试覆盖

可按 Phase 切分提交:每个 Phase 结束一次 `feat: ...` commit。
