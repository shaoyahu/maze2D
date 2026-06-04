/**
 * 移动端相机跟随的几何核心。
 *
 * 这一模块只做纯算术,不依赖 React / DOM / Canvas。`MazeCanvas`
 * 在 mobile 模式 redraw 时,用这三个函数算出"相机在屏幕的
 * 位置"和"可以拖到哪里"。
 *
 * 屏幕坐标 = `world * zoom - playerWorld * zoom + area/2 + pan`,
 * 其中 pan 是用户拖拽产生的额外偏移(由 `clampPan` 夹紧到合法范围)。
 *
 * @see /Users/bytedance/.claude/plans/lazy-chasing-liskov.md
 */
import type { Area, MazeLayout } from './mazeRenderer'

/**
 * 玩家附近"清晰可见" 的格数。决定 zoom 的大小:
 * `zoom = min(canvasW, canvasH) / (NEAR_VIEW_CELLS * cellSize)`。
 */
export const NEAR_VIEW_CELLS = 7

/**
 * Pinch-zoom 的下限 / 上限。`clampZoom` 用这两个常量把任意缩放值
 * 夹紧到合法区间,防止"迷宫缩成一个点"或"超出像素栅格" 的退化。
 */
export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 3

/**
 * 把 zoom 夹紧到 [min, max]。NaN 时回退到 1 (无缩放),保证调用方
 * 拿到的永远是有限数,可以安全地喂给 `transform: scale()` 之类的 API。
 */
export function clampZoom(zoom: number, min: number, max: number): number {
  if (Number.isNaN(zoom)) return 1
  if (zoom < min) return min
  if (zoom > max) return max
  return zoom
}

/**
 * Compute the pan that keeps a world point anchored under `anchor` (CSS px)
 * across a multiplicative zoom change. Identity when `factor === 1`; keeps
 * the canvas-centered anchor stable when `anchor === canvas/2`.
 *
 * Formula (per axis): newPan = oldPan + (anchor - canvas/2 - oldPan) * (1 - factor)
 */
export function zoomAroundPoint(
  state: { pan: { x: number; y: number }; zoom: number },
  anchor: { x: number; y: number },
  factor: number,
  canvas: { width: number; height: number },
): { pan: { x: number; y: number }; zoom: number } {
  const newZoom = state.zoom * factor
  return {
    pan: {
      x: state.pan.x + (anchor.x - canvas.width / 2 - state.pan.x) * (1 - factor),
      y: state.pan.y + (anchor.y - canvas.height / 2 - state.pan.y) * (1 - factor),
    },
    zoom: newZoom,
  }
}

/* eslint-disable @typescript-eslint/no-unused-vars */
/**
 * Target pan for "recenter" (回中). Always the origin — the hook layer
 * separately resets zoom. Kept as a function (not a constant object) so
 * callers can swap to a real center computation later (e.g. follow a
 * different anchor than the player).
 *
 * Parameters are accepted for the forward-compatible API shape; the
 * current stub ignores them and always returns the origin.
 */
export function recenterPan(
  _playerWorld: { x: number; y: number },
  _zoom: number,
  _canvas: { width: number; height: number },
  _mazeWorld: { width: number; height: number },
): { x: number; y: number } {
  return { x: 0, y: 0 }
}
/* eslint-enable @typescript-eslint/no-unused-vars */

/**
 * 把玩家的分数格子坐标折算成 layout 坐标系下的世界像素中心。
 * 不含 layout.originX/Y —— 那属于"迷宫在容器内居中" 的偏移,
 * 在 mobile 模式我们用 camera transform 自己处理。
 */
export function playerWorldCenter(
  player: { visualX: number; visualY: number },
  cellSize: number,
): { x: number; y: number } {
  return {
    x: (player.visualX + 0.5) * cellSize,
    y: (player.visualY + 0.5) * cellSize,
  }
}

/**
 * `zoom = min(canvasW, canvasH) / (NEAR_VIEW_CELLS * cellSize)`。
 *
 * - 较大迷宫(cellSize 较小):zoom > 1,玩家附近 7 格填满屏幕
 * - 较小迷宫(cellSize 较大):zoom < 1,应该走 desktop 路径(全图可见)
 */
export function computeZoom(
  layout: Pick<MazeLayout, 'cellSize'>,
  area: Area,
  nearCells: number,
): number {
  return Math.min(area.width, area.height) / (nearCells * layout.cellSize)
}

/**
 * 把 pan 夹紧到合法范围 —— "屏幕至少有一格跟迷宫重叠"。
 *
 * 推导:屏幕左 worldX = `playerWorld.x - panX/zoom - canvasW/(2*zoom)`,
 * 屏幕右 worldX = `playerWorld.x - panX/zoom + canvasW/(2*zoom)`。
 * "屏幕跟迷宫重叠" = `屏幕左 ≤ mazeWorld.width AND 屏幕右 ≥ 0`。
 * 化简得 `edgeMinX = playerWorld.x*zoom - mazeWorld.width*zoom - canvasW/2`,
 * `edgeMaxX = playerWorld.x*zoom + canvasW/2`(x 轴;y 轴同构)。
 *
 * 区间宽度 = `mazeWorld.width*zoom + canvasW`,恒 ≥ canvasW > 0,始终非空
 * —— 不再需要"玩家在屏幕内" 兜底。玩家可以完全出屏幕。
 */
export function clampPan(
  pan: { x: number; y: number },
  playerWorld: { x: number; y: number },
  zoom: number,
  canvas: { width: number; height: number },
  mazeWorld: { width: number; height: number },
): { x: number; y: number } {
  return {
    x: clamp(pan.x, playerWorld.x * zoom - mazeWorld.width * zoom - canvas.width / 2,
              playerWorld.x * zoom + canvas.width / 2),
    y: clamp(pan.y, playerWorld.y * zoom - mazeWorld.height * zoom - canvas.height / 2,
              playerWorld.y * zoom + canvas.height / 2),
  }
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min
  if (value > max) return max
  return value
}
