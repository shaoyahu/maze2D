/**
 * Tiny vibration helper.
 *
 * `navigator.vibrate` is a no-op on iOS Safari and is also
 * unavailable in some webviews — we guard both. The
 * `prefers-reduced-motion` media query is honored too: a user
 * who has asked the OS to dampen motion probably wants their
 * phone to stay still as well.
 */
import { prefersReducedMotion } from './a11y'

/**
 * Fire a short vibration if the platform supports it and the
 * user has not asked for reduced motion. Duration is in
 * milliseconds; values <= 0 are clamped to 0 (no-op).
 */
export function tryVibrate(durationMs: number): void {
  if (durationMs <= 0) return
  if (prefersReducedMotion()) return
  if (typeof navigator === 'undefined') return
  if (typeof navigator.vibrate !== 'function') return
  try {
    navigator.vibrate(durationMs)
  } catch {
    // Some browsers throw if the page hasn't had a user gesture
    // yet, or in cross-origin iframes. Swallow — haptics are
    // best-effort.
  }
}
