/**
 * 小巧的震动辅助。
 *
 * `navigator.vibrate` 在 iOS Safari 上是空操作，在某些 webview
 * 里也用不了 —— 两种情况我们都兜住。`prefers-reduced-motion`
 * 这个媒体查询同样遵守：已经在系统层面要求减弱动效的用户，大
 * 概率也不希望手机再嗡嗡响。
 */
import { prefersReducedMotion } from './a11y'

/**
 * 如果平台支持、且用户没有要求减少动效，就触发一次短震。持续
 * 时间单位为毫秒；<= 0 的值会被忽略（不做事）。
 */
export function tryVibrate(durationMs: number): void {
  if (durationMs <= 0) return
  if (prefersReducedMotion()) return
  if (typeof navigator === 'undefined') return
  if (typeof navigator.vibrate !== 'function') return
  try {
    navigator.vibrate(durationMs)
  } catch {
    // 部分浏览器在页面还没有用户手势、或跨源 iframe 里会抛。
    // 吞掉 —— 触感是尽力而为的。
  }
}
