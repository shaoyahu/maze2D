/**
 * 迷宫的纯布局计算 + 命令式绘制。
 *
 * `computeMazeLayout` 决定每个格子该画多大、整张迷宫在可用面积
 * 里怎么摆放。它独立导出，因为这样可以脱离 DOM 单独测试。
 *
 * `drawMaze` 负责实际渲染。它先画地板、再画墙、再画起点/终点
 * 标记。玩家**不**在这里画 —— 它在另一个动态层，这样静态迷宫
 * 位图可以缓存。
 *
 * 坐标约定：调用方传入的 `layout` 以 CSS 像素为单位，并在调用
 * 前 `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`。`drawMaze` 内部用的
 * 全部坐标都是 CSS 像素。
 */
import { type Cell, type Maze, Wall } from '@game/types'
import type { Theme } from './theme'

/** 以 CSS 像素为单位的像素面积（可见画布大小）。 */
export interface Area {
  width: number
  height: number
}

export interface MazeLayout {
  /** 一个迷宫格子的边长（CSS 像素）。 */
  cellSize: number
  /** 迷宫在 `area` 内的左上角（CSS 像素）。 */
  originX: number
  originY: number
  /** 整张迷宫画出来的 CSS 像素尺寸。 */
  width: number
  height: number
}

/**
 * 挑一个能塞进 `area` 的最大格子尺寸（不加内边距 —— 边界墙**就
 * 是**外框）。多出来的空间均匀居中。
 */
export function computeMazeLayout(maze: Maze, area: Area): MazeLayout {
  const cellSize = Math.max(
    1,
    Math.floor(Math.min(area.width / maze.width, area.height / maze.height)),
  )
  const width = cellSize * maze.width
  const height = cellSize * maze.height
  const originX = (area.width - width) / 2
  const originY = (area.height - height) / 2
  return { cellSize, originX, originY, width, height }
}

/**
 * 画出整张静态迷宫（地板、墙、起点、终点）。按设计**不**画
 * 玩家 —— 见文件头注释。
 */
export function drawMaze(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  maze: Maze,
  layout: MazeLayout,
  theme: Theme,
): void {
  const { cellSize, originX, originY } = layout

  // 地板（铺满整个迷宫矩形）。
  ctx.fillStyle = theme.floor
  ctx.fillRect(originX, originY, layout.width, layout.height)

  // 墙。
  ctx.strokeStyle = theme.wall
  ctx.lineWidth = theme.wallStroke
  ctx.lineCap = 'square'
  ctx.beginPath()
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const w = maze.cellWalls[y * maze.width + x] as number
      const cx = originX + x * cellSize
      const cy = originY + y * cellSize
      // 这个格子的北墙。
      if ((w & Wall.N) !== 0) {
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + cellSize, cy)
      }
      // 这个格子的西墙。
      if ((w & Wall.W) !== 0) {
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx, cy + cellSize)
      }
      // 南墙：只画最底下一行，避免重复。
      if (y === maze.height - 1 && (w & Wall.S) !== 0) {
        ctx.moveTo(cx, cy + cellSize)
        ctx.lineTo(cx + cellSize, cy + cellSize)
      }
      // 东墙：只画最右一列，避免重复。
      if (x === maze.width - 1 && (w & Wall.E) !== 0) {
        ctx.moveTo(cx + cellSize, cy)
        ctx.lineTo(cx + cellSize, cy + cellSize)
      }
    }
  }
  ctx.stroke()

  // 起点 + 终点标记（向格子内部内缩一点的小色块）。
  const markerInset = Math.max(2, Math.floor(cellSize * 0.2))
  drawMarker(ctx, maze.start, originX, originY, cellSize, markerInset, theme.start)
  drawMarker(ctx, maze.goal, originX, originY, cellSize, markerInset, theme.goal)
}

function drawMarker(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  cell: Cell,
  originX: number,
  originY: number,
  cellSize: number,
  inset: number,
  color: string,
): void {
  ctx.fillStyle = color
  ctx.fillRect(
    originX + cell.x * cellSize + inset,
    originY + cell.y * cellSize + inset,
    cellSize - 2 * inset,
    cellSize - 2 * inset,
  )
}
