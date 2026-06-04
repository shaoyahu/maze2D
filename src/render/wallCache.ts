/**
 * 静态迷宫位图缓存。
 *
 * 一局游戏里墙、地板、起点和终点都从不移动。我们把它们在当前
 * DPR 下一次性栅格化进一张离屏画布，然后每帧把那张位图直接 blit
 * 到可见画布。游戏循环每帧在缓存之上再画玩家；缓存本身在一局
 * 游戏中从不被改写。
 *
 * 优先使用 `OffscreenCanvas`（现代浏览器和 Worker 都有），否则
 * 退回到一个游离的 `<canvas>` 元素。其余代码看到的始终是一个
 * `CanvasImageSource` 兼容的对象。
 */
import type { Maze } from '@game/types'
import type { Area, MazeLayout } from './mazeRenderer'
import { computeMazeLayout, drawMaze } from './mazeRenderer'
import type { Theme } from './theme'

export type Bitmap = HTMLCanvasElement | OffscreenCanvas

export interface WallCache {
  /** 预先栅格化好的迷宫位图。 */
  bitmap: Bitmap
  /** 缓存所基于的布局。 */
  layout: MazeLayout
  /** `bitmap` 的物理（DPR 缩放后）像素尺寸。 */
  nativeWidth: number
  nativeHeight: number
}

/**
 * 构造一份新缓存。缓存持有一张尺寸为
 * `(area.width * dpr, area.height * dpr)` 的画布 —— **整个可见画布
 * 的尺寸**（不是迷宫矩形），这样 `drawMaze` 用其布局里的
 * `(originX, originY)` 偏移时，迷宫超出矩形右/下边界也不会被
 * 裁掉。位图在烘焙迷宫之前先用 `theme.bg` 填底，保证切主题时
 * 主画布不会闪现旧色。
 */
export function buildWallCache(
  maze: Maze,
  area: Area,
  dpr: number,
  theme: Theme,
): WallCache {
  const layout = computeMazeLayout(maze, area)
  const nativeWidth = Math.max(1, Math.round(area.width * dpr))
  const nativeHeight = Math.max(1, Math.round(area.height * dpr))
  const bitmap = createBitmap(nativeWidth, nativeHeight)
  const ctx = bitmap.getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null
  if (!ctx) {
    throw new Error('buildWallCache: 位图上拿不到 2D 上下文')
  }
  // 在离屏画布上撤销 DPR，用 CSS 像素坐标渲染。可见画布在绘制
  // 时会自己再施加 DPR 变换。
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  // 用 bg 填满整个位图。这样既消除初始透明态、也保证切主题时
  // 主画布不会闪现旧色 —— 迷宫矩形外的像素是显式画上去的 bg，
  // 不依赖 CSS 兜底。
  ctx.fillStyle = theme.bg
  ctx.fillRect(0, 0, area.width, area.height)
  drawMaze(ctx, maze, layout, theme)
  return { bitmap, layout, nativeWidth, nativeHeight }
}

/**
 * 把墙缓存 blit 到可见上下文。会重置可见上下文的变换，使坐标
 * 落在物理像素空间里。
 */
export function blitWallCache(ctx: CanvasRenderingContext2D, cache: WallCache): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, cache.nativeWidth, cache.nativeHeight)
  ctx.drawImage(cache.bitmap, 0, 0)
}

function createBitmap(w: number, h: number): Bitmap {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h)
  }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
