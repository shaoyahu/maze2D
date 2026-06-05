/**
 * 无障碍辅助函数。
 *
 * 纯函数 / 轻 DOM 工具，专门处理那些需要在多处读取的 a11y
 * 状态。每个辅助函数在非浏览器环境下调用都安全（返回一个
 * 安全的默认值）。
 */

/**
 * 如果用户在系统层面请求了"减少动效"，返回 `true`。在非浏览器
 * 环境（测试、SSR）下回落到 `false`，这样调用方就不用各自
 * 特判一次。
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
