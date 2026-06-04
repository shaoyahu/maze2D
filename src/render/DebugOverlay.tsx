/**
 * 开发期覆盖层:在屏幕角落打印关键变量,方便从手机截屏里直接读
 * 出生产环境的真实值 —— 浏览器 console 在移动端访问不便。
 *
 * 关键值:
 *  - 画布 CSS 尺寸 vs `<canvas>.width/height`(后者应 = CSS * DPR)
 *  - DPR
 *  - 玩家 cell / visualX / visualY(若 visual ≠ cell,说明 tween 卡住或初始值错)
 *  - 迷宫 start / goal / 尺寸
 *  - 布局 cellSize / originX / originY
 *  - 用 css/client 算出的"redraw 期望 transform"—— 玩家视觉位置
 *    跟这个对得上说明相机变换 ok;对不上指向 stale ref / 闭包。
 */
import { useEffect, useState, type ReactElement } from 'react'
import { getGame } from '../app/store/gameStore'
import { NEAR_VIEW_CELLS, computeZoom, playerWorldCenter } from './viewport'
import type { MazeCanvasHandle } from './MazeCanvas'

interface DebugOverlayProps {
  canvasRef: React.RefObject<MazeCanvasHandle | null>
}

interface Snapshot {
  cssW: number
  cssH: number
  backingW: number
  backingH: number
  dpr: number
  cellSize: number
  originX: number
  originY: number
  playerCell: { x: number; y: number } | null
  playerVisual: { x: number; y: number } | null
  tweenActive: boolean
  mazeW: number | null
  mazeH: number | null
  start: { x: number; y: number } | null
  goal: { x: number; y: number } | null
  // 在 overlay 端**独立**算一次 camera 期望值:跟 redraw 内用的是同一
  // 套函数,如果两边读到的 cssW/cssH/cellSize/player 都一致,结果应
  // 该跟 redraw 内部完全相同 —— 任何偏差都指向 stale ref / 闭包。
  cameraExpected: {
    pwX: number
    pwY: number
    zoom: number
    tx: number
    ty: number
  } | null
}

function readSnapshot(canvas: HTMLCanvasElement | null, handle: MazeCanvasHandle | null): Snapshot {
  const game = getGame()
  const layout = handle?.getLayout() ?? null
  let cameraExpected: Snapshot['cameraExpected'] = null
  if (layout && canvas) {
    const cssW = canvas.clientWidth
    const cssH = canvas.clientHeight
    const pw = playerWorldCenter(game.player, layout.cellSize)
    const zoom = computeZoom(layout, { width: cssW, height: cssH }, NEAR_VIEW_CELLS)
    cameraExpected = {
      pwX: pw.x,
      pwY: pw.y,
      zoom,
      tx: cssW / 2 - pw.x * zoom,
      ty: cssH / 2 - pw.y * zoom,
    }
  }
  return {
    cssW: canvas?.clientWidth ?? 0,
    cssH: canvas?.clientHeight ?? 0,
    backingW: canvas?.width ?? 0,
    backingH: canvas?.height ?? 0,
    dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    cellSize: layout?.cellSize ?? 0,
    originX: layout?.originX ?? 0,
    originY: layout?.originY ?? 0,
    playerCell: game.player.cell,
    playerVisual: { x: game.player.visualX, y: game.player.visualY },
    tweenActive: game.player.tween !== null,
    mazeW: game.maze?.width ?? null,
    mazeH: game.maze?.height ?? null,
    start: game.maze?.start ?? null,
    goal: game.maze?.goal ?? null,
    cameraExpected,
  }
}

export function DebugOverlay({ canvasRef }: DebugOverlayProps): ReactElement {
  const [snap, setSnap] = useState<Snapshot | null>(null)
  useEffect(() => {
    const tick = (): void => {
      const canvas = document.querySelector('canvas.game-canvas') as HTMLCanvasElement | null
      setSnap(readSnapshot(canvas, canvasRef.current))
    }
    tick()
    const id = window.setInterval(tick, 250)
    return () => window.clearInterval(id)
  }, [canvasRef])

  if (!snap) return <></>
  return (
    <div
      style={{
        position: 'fixed',
        left: 8,
        bottom: 8,
        zIndex: 50,
        background: 'rgba(0,0,0,0.75)',
        color: '#d1d5db',
        font: '11px/1.3 ui-monospace, Menlo, monospace',
        padding: '6px 8px',
        borderRadius: 4,
        maxWidth: '70vw',
        pointerEvents: 'none',
        whiteSpace: 'pre',
      }}
    >
      <div>
        css: {snap.cssW}×{snap.cssH}  back: {snap.backingW}×{snap.backingH}  dpr: {snap.dpr}
      </div>
      <div>layout: cell={snap.cellSize} origin=({snap.originX.toFixed(2)},{snap.originY.toFixed(2)})</div>
      <div>
        maze: {snap.mazeW ?? '-'}×{snap.mazeH ?? '-'}  start={snap.start ? `(${snap.start.x},${snap.start.y})` : '-'}  goal={snap.goal ? `(${snap.goal.x},${snap.goal.y})` : '-'}
      </div>
      <div>
        player cell=({snap.playerCell?.x},{snap.playerCell?.y})  visual=({snap.playerVisual?.x},{snap.playerVisual?.y})  tween={snap.tweenActive ? 'YES' : 'no'}
      </div>
      {snap.cameraExpected && (
        <>
          <div>
            cam: pw=({snap.cameraExpected.pwX.toFixed(1)},{snap.cameraExpected.pwY.toFixed(1)})  zoom={snap.cameraExpected.zoom.toFixed(3)}  tx={snap.cameraExpected.tx.toFixed(1)}  ty={snap.cameraExpected.ty.toFixed(1)}
          </div>
          <div>expected @ canvas center ({(snap.cssW / 2).toFixed(1)},{(snap.cssH / 2).toFixed(1)})</div>
        </>
      )}
    </div>
  )
}
