/**
 * 渲染层的主题与 CSS 变量读取器。
 *
 * 把主题对象显式化（而不是在渲染器里散落一堆 `getComputedStyle`
 * 调用）的好处是：
 *   - 渲染器可以通过手工构造主题对象在纯净环境下测试；
 *   - 主题改动只涉及一处；
 *   - 渲染器可以在没有 DOM 的环境里使用（比如服务端把迷宫
 *     渲染成 PNG）。
 */
export interface Theme {
  /** 迷宫外的画布背景。 */
  bg: string
  /** 单元格地板色（"开放"通道内部）。 */
  floor: string
  /** 画墙线用的颜色。 */
  wall: string
  /** 起点格标记的颜色。 */
  start: string
  /** 终点格标记的颜色。 */
  goal: string
  /**
   * 玩家身体的颜色。与 `goal` 区分开，免得玩家站在终点格时和
   * 终点的色块在视觉上糊成一团。
   */
  player: string
  /** 墙的描边宽度（CSS 像素，调用方会按 DPR 缩放）。 */
  wallStroke: number
}

/**
 * 默认主题 —— 与 `index.css` 中深色（默认）配色方案的 CSS 自定义
 * 属性一致。
 */
export const DARK_THEME: Theme = {
  bg: '#16171d',
  floor: '#1f2028',
  wall: '#f3f4f6',
  start: '#47bfff',
  goal: '#47bfff',
  player: '#aa3bff',
  wallStroke: 2,
}

export const LIGHT_THEME: Theme = {
  bg: '#f4f3ec',
  floor: '#ffffff',
  wall: '#1f2028',
  start: '#0084cc',
  goal: '#0084cc',
  player: '#7e14ff',
  wallStroke: 2,
}

/**
 * 从 document 的 CSS 自定义属性读取实时主题。拿不到 document 时
 * （比如 SSR，或者在没 DOM 的测试里）回落到深色主题默认值。
 */
export function readTheme(doc: Document | null = typeof document !== 'undefined' ? document : null): Theme {
  if (!doc) return DARK_THEME
  const styles = doc.documentElement ? getComputedStyle(doc.documentElement) : null
  const get = (name: string, fallback: string): string => {
    if (!styles) return fallback
    const v = styles.getPropertyValue(name).trim()
    return v.length > 0 ? v : fallback
  }
  return {
    bg: get('--bg', DARK_THEME.bg),
    floor: get('--maze-floor', DARK_THEME.floor),
    wall: get('--maze-wall', DARK_THEME.wall),
    // 起点格和终点格共用 `--goal` CSS 变量 —— 它们都扮演"标记"
    // 角色，紫色玩家负责在视觉上形成对比。
    start: get('--goal', DARK_THEME.start),
    goal: get('--goal', DARK_THEME.goal),
    player: get('--player', DARK_THEME.player),
    wallStroke: DARK_THEME.wallStroke,
  }
}
