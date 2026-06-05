import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { MazeCanvas, type MazeCanvasHandle } from './render/MazeCanvas'
import type { Maze } from '@game/types'
import { useKeyboardInput } from './input/useKeyboardInput'
import { startGameLoop, type GameLoop } from './render/gameLoop'
import { getGame, useGameStore } from './app/store/gameStore'
import { aggregateInput } from './input/aggregateInput'
import { MovePad, type MovePadHandle } from './render/MovePad'
import { DebugOverlay } from './render/DebugOverlay'
import { GRID_SIZES, useSettings } from './app/store/settingsStore'
import { readTheme, type Theme } from './render/theme'
import { Hud } from './render/Hud'
import { buildLevelMaze } from '@game/levels'
import { useViewportMode } from './app/hooks/useViewportMode'
import { useViewportGestures } from './app/hooks/useViewportGestures'

/**
 * 顶层壳。
 *
 * - 挂载时为当前关卡构建迷宫，之后每当用户换关卡 / 算法 / 尺寸
 *   （或点 "New maze" 给 `procedural` 重摇一颗种子）时重建。
 * - 把主题应用到 `<html data-theme>`，并把它向下传给 `MazeCanvas`，
 *   以让墙缓存重建。
 * - 把键盘和移动控件聚合成一个 `InputSource` 给游戏循环。
 * - 订阅 game store 拿到胜利条幅和 HUD 里要显示的步数。
 * - 胜利条幅上的 "Next" 会推进当前这一局：`endless` 提难度、
 *   `procedural` 重摇种子、手工设计的关卡则在同一张迷宫上把玩家
 *   重置到起点。
 */
function App() {
  const algorithm = useSettings((s) => s.algorithm)
  const gridSize = useSettings((s) => s.gridSize)
  const theme = useSettings((s) => s.theme)
  const level = useSettings((s) => s.level)
  const moves = useGameStore((s) => s.moves)
  const moveMode = useSettings((s) => s.moveMode)
  const status = useGameStore((s) => s.status)

  const canvasRef = useRef<MazeCanvasHandle | null>(null)
  const keyboardRef = useKeyboardInput()
  const movePadRef = useRef<MovePadHandle | null>(null)
  // 视口模式:移动端(<768px 宽)→ mobile,触发 camera transform + 玩家居中。
  // 用屏幕宽度做单一真理来源,与 MovePad.css 的媒体查询一致。
  const viewportMode = useViewportMode()
  const viewport = useViewportGestures({ enabled: viewportMode === 'mobile' })

  // 当前激活的主题对象 —— 用户切换模式时从 CSS 自定义属性重新
  // 读一次。真正的 `data-theme` 写入和重新读取都放在
  // `useLayoutEffect` 里、**不**在渲染体里做：在渲染体里读 CSS
  // 变量会拿到**上一次**的 `data-theme`（因为改它的那个 effect
  // 在渲染之后才跑），这样切主题后第一帧的墙缓存会用旧色重建。
  // 放在 `useLayoutEffect` 里让重渲染在 paint 之前同步完成，新
  // 主题从第一帧就能看到。
  const [activeTheme, setActiveTheme] = useState<Theme>(() => readTheme())
  useLayoutEffect(() => {
    const root = document.documentElement
    if (theme === 'auto') {
      root.removeAttribute('data-theme')
    } else {
      root.setAttribute('data-theme', theme)
    }
    // 在上面那次 DOM 写入**之后**读 CSS 变量，这样看到的是新
    // 主题，不是旧的。这是同步"DOM 变更后的派生状态"的官方做法
    // —— 见 `activeTheme` 上面的块注释。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveTheme(readTheme())
  }, [theme])

  // 无尽模式的难度 —— 每赢一局 +1。其他关卡下恒为 0，代码里
  // 也不会拿它当别的旋钮用。
  const [endlessDifficulty, setEndlessDifficulty] = useState(0)

  // `procedural` 用的种子。"New maze" 按钮和胜利条幅的 "Next"
  // 都会重摇。
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 0xffffffff))

  // 迷宫由 (level, algorithm, gridSize, seed, endlessDifficulty)
  // 经 useMemo 派生 —— 只有这几项之一变了才重新生成，且永远不
  // 在 useEffect 里 setState。
  const maze = useMemo<Maze | null>(() => {
    return buildLevelMaze(level, {
      algorithm,
      size: GRID_SIZES[gridSize],
      seed,
      difficulty: level === 'endless' ? endlessDifficulty : 0,
    })
  }, [level, algorithm, gridSize, seed, endlessDifficulty])

  // 迷宫变化时同步进 game store。
  useEffect(() => {
    if (maze) getGame().setMaze(maze)
  }, [maze])

  // 迷宫变了 → pan 和 zoom 全重置,玩家可以重新从迷宫中心出发。
  useEffect(() => {
    viewport.recenter()
  }, [maze, viewport])

  // 两路输入源都挂好之后再启动游戏循环。这里不依赖"子 effect
  // 早于父 effect 跑"这种隐式顺序，而是下一帧再检查一次 —— 哪
  // 个 ref 还没就位就等。这样对子挂载 effect 的依赖被显式写出
  // 来，而不是脆弱地依赖未来加进来的中间 effect。
  //
  // `getInput` 闭包每帧由 `startGameLoop` 重读两个 ref —— 这样
  // 即使移动控件在未来被条件挂载/卸载、键盘源被重建，循环也不
  // 会"冻结"在第一次拿到的 source 上。`aggregateInput` 本身只是
  // 把两个 source 的 `read()` 接起来，没状态，所以每帧重造没有额
  // 外开销。
  useEffect(() => {
    let cancelled = false
    let loop: GameLoop | null = null
    let polls = 0
    const MAX_POLLS = 120 // ~2 秒 @60fps；超过就放弃，正常情况下一帧内就位

    const start = (): void => {
      if (cancelled) return
      const k = keyboardRef.current
      const j = movePadRef.current?.input
      if (!k || !j) {
        if (++polls >= MAX_POLLS) return
        // 推迟到下一帧；那时子挂载 effect 应该已经填好了两个 ref。
        requestAnimationFrame(start)
        return
      }
      loop = startGameLoop({
        getInput: () => {
          const kk = keyboardRef.current
          const jj = movePadRef.current?.input
          if (!kk || !jj) return null
          return aggregateInput([kk, jj])
        },
        getCanvas: () => canvasRef.current,
      })
    }
    start()

    return () => {
      cancelled = true
      loop?.stop()
    }
  }, [keyboardRef])

  const onNewMaze = useCallback(() => {
    setSeed(Math.floor(Math.random() * 0xffffffff))
  }, [])

  const onReset = useCallback(() => {
    getGame().resetPlayer()
    viewport.resetPan()
  }, [viewport])

  const onNext = useCallback(() => {
    if (level === 'endless') {
      setEndlessDifficulty((d) => d + 1)
    } else if (level === 'procedural') {
      setSeed(Math.floor(Math.random() * 0xffffffff))
    } else {
      // 手工设计关卡：迷宫固定，把玩家重置到起点重玩。
      getGame().resetPlayer()
    }
  }, [level])

  // ref + effect：胜利条幅出现时，把焦点放到 "Next" 按钮上，
  // 并把 Esc 绑到同一个动作 —— 这样键盘用户不用再把鼠标挪过去。
  const winBtnRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (status !== 'won') return
    winBtnRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onNext()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [status, onNext])

  return (
    <div className="app-root">
      <MazeCanvas
        ref={canvasRef}
        canvasRef={viewport.canvasRef}
        panRef={viewport.panRef}
        zoomRef={viewport.zoomRef}
        maze={maze}
        theme={activeTheme}
        viewportMode={viewportMode}
      />
      <MovePad ref={movePadRef} mode={moveMode} />
      <Hud
        onNewMaze={onNewMaze}
        onReset={onReset}
        moves={moves}
        onZoomIn={() => viewport.setZoom(viewport.zoomRef.current * 1.25)}
        onZoomOut={() => viewport.setZoom(viewport.zoomRef.current / 1.25)}
        onRecenter={viewport.recenter}
        viewportMode={viewportMode}
      />
      {import.meta.env.DEV && <DebugOverlay canvasRef={canvasRef} />}
      {status === 'won' && (
        <div className="win-banner" role="status" aria-live="polite">
          <strong>胜利！</strong>
          <span> 共 {moves} 步</span>
          <button
            ref={winBtnRef}
            className="win-banner-btn"
            onClick={onNext}
            type="button"
          >
            {level === 'endless' ? '下一关' : level === 'procedural' ? '新迷宫' : '再玩一次'}
          </button>
        </div>
      )}
    </div>
  )
}

export default App
