import { useEffect, useRef, useState } from 'react'
import { MazeCanvas } from './render/MazeCanvas'
import { createRng } from './game/rng'
import { generateDfs } from './game/generators/dfs'
import type { Maze } from './game/types'

/**
 * Top-level shell. Picks a random DFS maze on first mount and feeds
 * it to <MazeCanvas>. Phase 4 wires up the game loop + player; this
 * is intentionally minimal so the render layer can be verified
 * visually in isolation.
 */
function App() {
  const [maze, setMaze] = useState<Maze | null>(() =>
    generateDfs(30, 30, Math.floor(Math.random() * 0xffffffff), createRng(Math.floor(Math.random() * 0xffffffff))),
  )
  const canvasRef = useRef<{ redraw: () => void } | null>(null)

  // Force a redraw whenever the maze reference changes.
  useEffect(() => {
    canvasRef.current?.redraw()
  }, [maze])

  // Dev affordance: press "R" to regenerate the maze. Phase 6 will
  // replace this with a proper algorithm picker in the HUD.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') {
        const seed = Math.floor(Math.random() * 0xffffffff)
        setMaze(generateDfs(30, 30, seed, createRng(seed)))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="app-root">
      <MazeCanvas ref={canvasRef as never} maze={maze} />
    </div>
  )
}

export default App
