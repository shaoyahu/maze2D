/**
 * Theme + CSS-variable reader for the render layer.
 *
 * Keeping the theme object explicit (rather than scattered
 * `getComputedStyle` calls inside the renderer) means:
 *   - the renderer is testable in pure isolation by passing a
 *     hand-built theme object,
 *   - theming changes only require updating one site,
 *   - the renderer can be used in environments without a DOM
 *     (e.g. snapshotting a maze to a PNG on a server).
 */
export interface Theme {
  /** Canvas background behind the maze. */
  bg: string
  /** Cell floor color (the "open" area inside a passage). */
  floor: string
  /** Color used to draw wall lines. */
  wall: string
  /** Color of the start cell. */
  start: string
  /** Color of the goal cell. */
  goal: string
  /** Wall stroke width in CSS pixels (will be DPR-scaled by the caller). */
  wallStroke: number
}

/**
 * Default theme — matches the CSS custom properties in `index.css`
 * for the dark (default) color scheme.
 */
export const DARK_THEME: Theme = {
  bg: '#16171d',
  floor: '#1f2028',
  wall: '#f3f4f6',
  start: '#47bfff',
  goal: '#aa3bff',
  wallStroke: 2,
}

export const LIGHT_THEME: Theme = {
  bg: '#f4f3ec',
  floor: '#ffffff',
  wall: '#1f2028',
  start: '#0084cc',
  goal: '#7e14ff',
  wallStroke: 2,
}

/**
 * Read the live theme from the document's CSS custom properties.
 * Falls back to the dark theme defaults if the document is
 * unavailable (e.g. SSR, or running inside a test without a DOM).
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
    start: get('--goal', DARK_THEME.start),
    goal: get('--player', DARK_THEME.goal),
    wallStroke: DARK_THEME.wallStroke,
  }
}
