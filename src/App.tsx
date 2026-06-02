import { useEffect, useRef } from 'react'

/**
 * Phase 0 scaffold.
 *
 * Mounts a single <canvas> that fills the viewport and paints a dark
 * background. The actual maze rendering / input / game loop arrive in
 * later phases.
 */
function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const paint = () => {
      const dpr = window.devicePixelRatio || 1
      const rect = canvas.getBoundingClientRect()
      const targetW = Math.max(1, Math.floor(rect.width * dpr))
      const targetH = Math.max(1, Math.floor(rect.height * dpr))
      if (canvas.width !== targetW) canvas.width = targetW
      if (canvas.height !== targetH) canvas.height = targetH

      // Reset transform then re-apply DPR scale.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const styles = getComputedStyle(document.documentElement)
      const bg = styles.getPropertyValue('--bg').trim() || '#16171d'
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, rect.width, rect.height)
    }

    paint()
    const ro = new ResizeObserver(paint)
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [])

  return (
    <div className="app-root">
      <canvas ref={canvasRef} className="game-canvas" aria-label="Maze game canvas" />
    </div>
  )
}

export default App
