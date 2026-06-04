/**
 * 当前视口是不是"移动端"。
 *
 * 移动端判定 = `window.matchMedia('(max-width: 768px)')` 命中。
 * 用屏幕宽度做信号,而不是触屏指针 —— 这样 CSS 和 JS 用同一个
 * 真理来源,后续 MazeCanvas / playerRenderer 在 JS 里做"移动端
 * 迷宫缩放 + 玩家居中 + 拖拽"时不用再开一套判断。
 *
 * @see src/render/Joystick.css —— CSS 媒体查询也用同一个
 *      breakpoint (768px / 769px 那条线),改这里时两边都改。
 */
import { useEffect, useState } from 'react'

export type ViewportMode = 'mobile' | 'desktop'

/** 屏幕宽度 ≤ 此值视为"移动端"。CSS 那边用 769px = 768px + 1。 */
const MOBILE_QUERY = '(max-width: 768px)'

function readMode(): ViewportMode {
  return window.matchMedia(MOBILE_QUERY).matches ? 'mobile' : 'desktop'
}

export function useViewportMode(): ViewportMode {
  // 首次渲染同步读一次,避免 layout 跳变(SSR 场景下 window 不存在,
  // 我们是纯 CSR,这里 typeof 检查是纯防御)。
  const [mode, setMode] = useState<ViewportMode>(() => readMode())

  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY)
    const onChange = (): void => setMode(readMode())
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  return mode
}
