import { useEffect, useRef, useState } from 'react'
import { MazeCanvas, type MazeCanvasHandle } from './render/MazeCanvas'
import { createRng } from './game/rng'
import { generateDfs } from './game/generators/dfs'
import type { Maze } from './game/types'
import { useKeyboardInput } from './input/useKeyboardInput'
import { startGameLoop } from './render/gameLoop'
import { getGame, useGameStore } from './app/store/gameStore'

/**
 * Top-level shell. Generates a 30x30 DFS maze, mounts the canvas,
 * starts the RAF game loop, and feeds keyboard input to the store.
 * Phase 5/6 will add the joystick + algorithm picker on top.
 */
function App() {
  const [maze, setMaze] = useState<Maze | null>(() => {
    const seed = Math.floor(Math.random() * 0xffffffff)
    return generateDfs(30, 30, seed, createRng(seed))
  })
  const canvasRef = useRef<MazeCanvasHandle | null>(null)
  const inputRef = useKeyboardInput()
  const status = useGameStore((s) => s.status)
  const moves = useGameStore((s) => s.moves)

  // Sync maze into the store whenever it changes.
  useEffect(() => {
    if (maze) getGame().setMaze(maze)
  }, [maze])

  // Start the game loop once the canvas handle is available and the
  // input source is mounted.
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    const loop = startGameLoop({
      input,
      getCanvas: () => canvasRef.current,
    })
    return () => loop.stop()
  }, [inputRef])

  // Dev affordance: press "R" to regenerate, "Backspace" to reset the
  // player on the current maze. Phase 6 replaces these with HUD
  // buttons.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') {
        const seed = Math.floor(Math.random() * 0xffffffff)
        setMaze(generateDfs(30, 30, seed, createRng(seed)))
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        getGame().resetPlayer()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="app-root">
      <MazeCanvas ref={canvasRef} maze={maze} />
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
