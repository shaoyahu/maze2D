/**
 * Accessibility helpers.
 *
 * Pure / DOM-light utilities for the bits of a11y state that need
 * to be read from more than one place. Each helper is safe to
 * call in non-browser environments (returns a safe default).
 */

/**
 * True if the user has requested reduced motion at the OS
 * level. Falls back to `false` in non-browser contexts (tests,
 * SSR) so callers don't have to special-case it.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
