import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MazeCanvas, type MazeCanvasHandle } from './render/MazeCanvas'
import { createRng } from './game/rng'
import { GENERATORS } from './game/registry'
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

/**
 * Top-level shell.
 *
 * - Generates a maze on mount and whenever the user picks a new
 *   algorithm / size (or hits "New maze", which rolls a new seed).
 * - Applies the theme to `<html data-theme>` and threads it
 *   through to `MazeCanvas` so the wall cache rebuilds.
 * - Aggregates keyboard + joystick into a single `InputSource`
 *   for the game loop.
 * - Subscribes to the game store for the win banner and the
 *   move count shown in the HUD.
 */
function App() {
  const algorithm = useSettings((s) => s.algorithm)
  const gridSize = useSettings((s) => s.gridSize)
  const theme = useSettings((s) => s.theme)
  const moves = useGameStore((s) => s.moves)
  const status = useGameStore((s) => s.status)

  const canvasRef = useRef<MazeCanvasHandle | null>(null)
  const keyboardRef = useKeyboardInput()
  const joystickRef = useRef<JoystickHandle | null>(null)

  // Active theme object — recomputed when the user picks a
  // different mode. We read from CSS custom properties (which
  // already encode light/dark) so the rest of the code stays
  // theme-agnostic.
  const activeTheme = readTheme()

  // Maze is derived from (algorithm, gridSize, seed) via useMemo
  // — we only re-generate when one of those changes, and we
  // never call setState inside a useEffect.
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 0xffffffff))
  const maze = useMemo<Maze | null>(() => {
    const n = GRID_SIZES[gridSize]
    const gen = GENERATORS[algorithm]
    return gen(n, n, seed, createRng(seed))
  }, [algorithm, gridSize, seed])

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

  return (
    <div className="app-root">
      <MazeCanvas ref={canvasRef} maze={maze} theme={activeTheme} />
      <Joystick ref={joystickRef} />
      <Hud onNewMaze={onNewMaze} onReset={onReset} moves={moves} />
      {status === 'won' && (
        <div className="win-banner" role="status" aria-live="polite">
          <strong>You won!</strong>
          <span> {moves} move{moves === 1 ? '' : 's'}</span>
        </div>
      )}
    </div>
  )
}

export default App
