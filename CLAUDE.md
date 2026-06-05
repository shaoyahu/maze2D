# CLAUDE.md

Guidance for Claude Code when working in this repository.
使用中文回复信息。

## Project

2D maze game: generate + play in the browser.

- **Stack:** Vite + React 19 + TypeScript + Zustand
- **Output:** Web (desktop + mobile browsers)
- **Goal:** a polished, playable browser game with multiple generation
  algorithms, hand-designed levels, virtual joystick, and theme toggle

## Commands

```bash
npm install              # install deps
npm run dev              # Vite dev server
npm run build            # tsc -b && vite build
npm run preview          # serve the production build
npm test                 # vitest run (single pass)
npm run test:watch       # vitest watch mode
npm run test:coverage    # vitest with v8 coverage
npm run lint             # eslint .
npm run typecheck        # tsc -b --noEmit
```

CI runs `typecheck → lint → test → build` on every push / PR to `main`
(`.github/workflows/ci.yml`).

## Architecture

```
src/
├── main.tsx              # React entry
├── App.tsx               # Top-level shell: maze building, theme, game loop
├── index.css             # CSS variables (theme tokens) + base styles
├── game/                 # PURE kernel — no React, no DOM, no Canvas
│   ├── types.ts          # Maze, Cell, Wall, Direction, Player, GameState
│   ├── grid.ts           # row-major indexing, wall bit ops, neighbor
│   ├── rng.ts            # mulberry32 seedable PRNG
│   ├── movement.ts       # attemptMove, startTween, stepTween
│   ├── pathfinding.ts    # BFS (oracle for tests + dev "show solution")
│   ├── levels.ts         # hand layouts + procedural + endless dispatcher
│   ├── registry.ts       # AlgoId -> generator lookup
│   └── generators/
│       ├── dfs.ts        # Recursive Backtracker
│       ├── prim.ts       # Randomized Prim's
│       ├── kruskal.ts    # Kruskal's with path-compressing union-find
│       └── wilson.ts     # Loop-erased random walk
├── app/store/            # Zustand stores
│   ├── gameStore.ts      # maze + player + tween + moves + status
│   ├── settings.ts       # PersistedSettings + localStorage IO
│   └── settingsStore.ts  # thin React subscription wrapper
├── input/                # InputSource contract
│   ├── inputSource.ts    # interface
│   ├── aggregateInput.ts # combine N sources, first-non-null wins
│   ├── useKeyboardInput.ts  # arrow keys + WASD
│   └── joystickInput.ts  # virtual stick with deadzone + hysteresis
├── render/               # Canvas + React
│   ├── MazeCanvas.tsx    # <canvas> host, ResizeObserver, DPR
│   ├── mazeRenderer.ts   # computeMazeLayout + drawMaze
│   ├── playerRenderer.ts # drawPlayer
│   ├── wallCache.ts      # OffscreenCanvas cache of static walls
│   ├── gameLoop.ts       # RAF tick: read input -> step -> repaint
│   ├── theme.ts          # Theme interface + readTheme() from CSS vars
│   ├── Hud.tsx + Hud.css # toolbar (level / algo / size / theme / moves)
│   └── Joystick.tsx + Joystick.css  # touch surface
└── util/
    ├── a11y.ts           # prefersReducedMotion()
    └── haptics.ts        # tryVibrate() respecting reduced motion
```

**Hard boundary:** `src/game/` must not import from React, DOM, or
Canvas. Adding such an import is a code-review red flag.

## Conventions

- **No mutation.** `Maze` is `readonly` end to end. `Player` evolves via
  `stepTween` / `attemptMove` which return new objects.
- **Strict TS.** `strict` + `noUncheckedIndexedAccess` +
  `exactOptionalPropertyTypes` are all on. `Uint8Array` reads need an
  `as number` cast — that's expected and bounded.
- **No `any`, no `console.log`, no TODO/FIXME** in committed code.
- **Test first.** Generators / movement / rng / pathfinding are
  driven by Vitest + fast-check property tests.
- **Path alias:** `@game/*` -> `src/game/*` (Vite + tsconfig).
- **Commit messages:** conventional commits (`feat:`, `fix:`, `refactor:`).
  See global `git-workflow` rule for the full format.

## Theme

Two CSS variable names drive the brand colors in `index.css`:

- `--player` — the player body (purple in dark, deep purple in light)
- `--goal` — the goal / start cell marker (cyan in dark, deep blue in light)

The renderer reads these via `readTheme()` into a `Theme` object that
also exposes `bg`, `floor`, `wall`, `wallStroke`. Adding a new theme
token means updating `index.css` + `Theme` interface + `readTheme()`.

## Accessibility

- Reduced motion: `prefers-reduced-motion` honored for tweens and
  vibration (`src/util/a11y.ts`, `src/util/haptics.ts`).
- 44px minimum touch targets on HUD buttons.
- Win banner auto-focuses its primary button; `Esc` advances.
- `aria-label` / `aria-live` on canvas, joystick, picks, and counters.

## Git

- Default branch: `main`. No remotes are configured (yet).
- See `/Users/bytedance/.claude/projects/-Users-bytedance-code-self-maze2D/`
  for session memory and per-project conventions.
