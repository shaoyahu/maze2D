import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MazeCanvas, type MazeCanvasHandle } from './render/MazeCanvas'
import type { Maze } from './game/types'
import { useKeyboardInput } from './input/useKeyboardInput'
import { startGameLoop } from './render/gameLoop'
import { getGame, useGameStore } from './app/store/gameStore'
import { aggregateInput } from './input/aggregateInput'
import { Joystick, type JoystickHandle } from './render/Joystick'
import type { InputSource } from './input/inputSource'
import { GRID_SIZES, useSettings } from './app/store/settingsStore'
import { readTheme } from './render/theme'
import { Hud } from './render/Hud'
import { buildLevelMaze } from './game/levels'

/**
 * Top-level shell.
 *
 * - Builds a maze for the current level on mount and whenever the
 *   user picks a new level / algorithm / size (or hits "New maze",
 *   which rolls a new seed for `procedural`).
 * - Applies the theme to `<html data-theme>` and threads it
 *   through to `MazeCanvas` so the wall cache rebuilds.
 * - Aggregates keyboard + joystick into a single `InputSource`
 *   for the game loop.
 * - Subscribes to the game store for the win banner and the
 *   move count shown in the HUD.
 * - "Next" on the win banner advances the run: `endless` bumps
 *   the difficulty, `procedural` rolls a new seed, hand-designed
 *   levels reset the player on the same maze.
 */
function App() {
  const algorithm = useSettings((s) => s.algorithm)
  const gridSize = useSettings((s) => s.gridSize)
  const theme = useSettings((s) => s.theme)
  const level = useSettings((s) => s.level)
  const moves = useGameStore((s) => s.moves)
  const status = useGameStore((s) => s.status)

  const canvasRef = useRef<MazeCanvasHandle | null>(null)
  const keyboardRef = useKeyboardInput()
  const joystickRef = useRef<JoystickHandle | null>(null)

  // Active theme object — recomputed when the user picks a
  // different mode. We read from CSS custom properties (which
  // already encode light/dark) so the rest of the code stays
  // theme-agnostic. Memoized on `theme` so theme switches
  // propagate to the wall cache via a fresh reference, and we
  // don't hit `getComputedStyle` on every render.
  // `theme` is a re-run trigger, not data — `readTheme()` reads
  // the live CSS variables on its own.
  const activeTheme = useMemo(() => {
    void theme
    return readTheme()
  }, [theme])

  // Endless mode difficulty — grows each win. Stays at 0 for
  // other levels; we never use it as a knob elsewhere.
  const [endlessDifficulty, setEndlessDifficulty] = useState(0)

  // Seed for `procedural` runs. Re-rolled by the "New maze"
  // button and the "Next" button on the win banner.
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 0xffffffff))

  // Maze is derived from (level, algorithm, gridSize, seed,
  // endlessDifficulty) via useMemo — we only re-generate when
  // one of those changes, and we never call setState inside a
  // useEffect.
  const maze = useMemo<Maze | null>(() => {
    return buildLevelMaze(level, {
      algorithm,
      size: GRID_SIZES[gridSize],
      seed,
      difficulty: level === 'endless' ? endlessDifficulty : 0,
    })
  }, [level, algorithm, gridSize, seed, endlessDifficulty])

  // Sync maze into the game store whenever it changes.
  useEffect(() => {
    if (maze) getGame().setMaze(maze)
  }, [maze])

  // Reflect the theme on the document root so CSS variables in
  // index.css pick the right palette.
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'auto') {
      root.removeAttribute('data-theme')
    } else {
      root.setAttribute('data-theme', theme)
    }
  }, [theme])

  // Start the game loop once both input sources are mounted.
  // Children's useEffects run before this one, so both refs are
  // populated by the time we read them.
  useEffect(() => {
    const k = keyboardRef.current
    const j = joystickRef.current?.input
    if (!k || !j) return
    const input: InputSource = aggregateInput([k, j])
    const loop = startGameLoop({
      input,
      getCanvas: () => canvasRef.current,
    })
    return () => {
      loop.stop()
      input.destroy()
    }
  }, [keyboardRef])

  const onNewMaze = useCallback(() => {
    setSeed(Math.floor(Math.random() * 0xffffffff))
  }, [])

  const onReset = useCallback(() => {
    getGame().resetPlayer()
  }, [])

  const onNext = useCallback(() => {
    if (level === 'endless') {
      setEndlessDifficulty((d) => d + 1)
    } else if (level === 'procedural') {
      setSeed(Math.floor(Math.random() * 0xffffffff))
    } else {
      // Hand-designed level: maze is fixed, just reset the
      // player so they can play it again.
      getGame().resetPlayer()
    }
  }, [level])

  // Ref + effect: when the win banner appears, focus the "Next"
  // button and bind Esc to the same action so keyboard users
  // don't need to mouse over to dismiss the banner.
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
      <MazeCanvas ref={canvasRef} maze={maze} theme={activeTheme} />
      <Joystick ref={joystickRef} />
      <Hud onNewMaze={onNewMaze} onReset={onReset} moves={moves} />
      {status === 'won' && (
        <div className="win-banner" role="status" aria-live="polite">
          <strong>You won!</strong>
          <span> {moves} move{moves === 1 ? '' : 's'}</span>
          <button
            ref={winBtnRef}
            className="win-banner-btn"
            onClick={onNext}
            type="button"
          >
            {level === 'endless' ? 'Next level' : level === 'procedural' ? 'New maze' : 'Play again'}
          </button>
        </div>
      )}
    </div>
  )
}

export default App
