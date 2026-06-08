# maze2D

浏览器里的 2D 迷宫游戏:程序化生成 + 玩家亲手走 + 多算法 / 多关卡 / 移动端虚拟摇杆 / 深浅主题。

- **技术栈**:Vite + React 19 + TypeScript + Zustand
- **运行平台**:Web(桌面 + 移动浏览器)
- **设计目标**:可玩、可读、可改 ── 纯游戏内核(可移植)+ React 渲染层(易迭代)

## 特性

- **4 种迷宫生成算法**:DFS / Prim / Kruskal / Wilson,可一键切换
- **3+1 关卡**:3 个手工设计关卡 + 程序化生成 + 无尽模式
- **3 种网格尺寸**:15×15 / 30×30 / 50×50
- **双移动端输入**:虚拟摇杆(传统模拟摇杆)+ 4 键 D-pad(类似游戏机方向键),HUD 可切换;选择持久化到 localStorage
- **键盘控制**:桌面端方向键 / WASD
- **深 / 浅 / 跟随系统** 三种主题,基于 CSS 变量,首帧正确无闪烁
- **高分屏 / DPR 适配**:Retina / 手机屏不糊
- **移动端相机**:拖动 / 双指缩放 / 玩家居中跟随
- **可访问性**:44px 触控目标、`prefers-reduced-motion` 尊重、ARIA 标签、`Esc` 推进胜利条幅
- **零运行时依赖外露**:`react` / `react-dom` / `zustand` 三个

## 快速开始

```bash
npm install              # 装依赖
npm run dev              # 起 Vite dev server,默认 http://localhost:5173
npm run build            # 生产构建到 dist/
npm run preview          # 预览生产构建
npm test                 # 单次跑 vitest
npm run test:watch       # vitest watch 模式
npm run test:coverage    # vitest + v8 覆盖率
npm run lint             # eslint .
npm run typecheck        # tsc -b --noEmit
```

CI 跑 `typecheck → lint → test → build`(见 `.github/workflows/`)。

## 项目结构

```
src/
├── main.tsx              # React 入口
├── App.tsx               # 顶层壳:迷宫构建、主题、游戏循环
├── index.css             # CSS 变量(主题 token)+ 基础样式
├── game/                 # 纯内核 ── 不 import React / DOM / Canvas
│   ├── types.ts          # Maze, Cell, Wall, Direction, Player, GameState
│   ├── grid.ts           # row-major 索引,墙位运算,邻居
│   ├── rng.ts            # mulberry32 种子 PRNG
│   ├── movement.ts       # attemptMove, startTween, stepTween
│   ├── pathfinding.ts    # BFS(测试预言机 + dev "show solution")
│   ├── levels.ts         # 手工布局 + procedural + endless 分发
│   ├── registry.ts       # AlgoId -> 生成器查找
│   └── generators/       # dfs / prim / kruskal / wilson
├── app/store/            # Zustand stores
│   ├── gameStore.ts      # 迷宫 + 玩家 + tween + 步数 + 状态
│   ├── settings.ts       # PersistedSettings + localStorage IO
│   └── settingsStore.ts  # 薄 React 订阅适配器
├── input/                # InputSource 契约
│   ├── inputSource.ts    # 接口
│   ├── aggregateInput.ts # 组合多源,first-non-null
│   ├── useKeyboardInput.ts
│   ├── joystickInput.ts  # 摇杆(死区 + 滞后)
│   └── dpadInput.ts      # 4 键 D-pad
├── render/               # Canvas + React
│   ├── MazeCanvas.tsx    # <canvas> 宿主 + ResizeObserver + DPR
│   ├── mazeRenderer.ts   # computeMazeLayout + drawMaze
│   ├── playerRenderer.ts # 玩家
│   ├── wallCache.ts      # 离屏墙缓存
│   ├── gameLoop.ts       # RAF tick:读输入 -> 步进 -> 重绘
│   ├── viewport.ts       # 相机几何纯函数
│   ├── theme.ts          # Theme 接口 + readTheme() 从 CSS 变量读
│   ├── Hud.tsx + .css    # 工具栏(关卡 / 算法 / 尺寸 / 主题 / 步数 / 移动方式)
│   └── MovePad.tsx + .css # 移动控件(摇杆 / 4 键)
├── app/hooks/            # 自定义 hook
│   ├── useViewportMode.ts    # 屏幕宽 -> mobile/desktop
│   └── useViewportGestures.ts # 拖动 / 双指缩放
└── util/
    ├── a11y.ts           # prefersReducedMotion()
    └── haptics.ts        # tryVibrate() 尊重 reduced motion
```

**硬边界**:`src/game/` 不得 import React / DOM / Canvas。Code review 红线。

## 测试

```bash
npm test                       # 27 文件,256 测试
npm run test:coverage          # v8 覆盖率
npx playwright test            # E2E(chromium,iPhone 12/13/14 viewport)
```

测试文件与源码同位(`foo.ts` ↔ `foo.test.ts`),纯内核层(`src/game/`)覆盖率高,UI 层不强求。

## 文档

- [CLAUDE.md](./CLAUDE.md) ── 面向 Claude Code 的项目约束与约定
- [docs/PLAN.md](./docs/PLAN.md) ── 立项时的实现计划(前瞻)
- [docs/TECHNICAL.md](./docs/TECHNICAL.md) ── 实现回顾:重难点与解决方案
- [docs/superpowers/specs/](./docs/superpowers/specs/) ── 设计文档归档
- [docs/superpowers/plans/](./docs/superpowers/plans/) ── 实施计划归档

## 命令速查

| 场景 | 命令 |
|---|---|
| 起开发服务器 | `npm run dev` |
| 跑一次所有测试 | `npm test` |
| 边写边看测试 | `npm run test:watch` |
| 看覆盖率 | `npm run test:coverage` |
| 单独类型检查 | `npm run typecheck` |
| 单独 lint | `npm run lint` |
| 生产构建 | `npm run build` |
| 预览生产构建 | `npm run preview` |
| 跑 E2E | `npx playwright test` |
