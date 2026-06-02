/**
 * Combine multiple `InputSource`s into one.
 *
 * Each frame we read the underlying sources in order and return
 * the first non-null direction. `destroy()` is forwarded to all
 * of them so cleanup is one call regardless of how many sources
 * were combined.
 *
 * The order is significant: when both keyboard and joystick are
 * active simultaneously, the first source wins. In practice users
 * only use one at a time, so this is rarely observable — but
 * passing `[keyboard, joystick]` (the convention we use in App)
 * means the keyboard remains the canonical input on desktop, and
 * the joystick only contributes when the keyboard is idle.
 */
import type { InputSource } from './inputSource'
import type { Direction } from '../game/types'

export function aggregateInput(sources: readonly InputSource[]): InputSource {
  return {
    read(): Direction | null {
      for (const s of sources) {
        const d = s.read()
        if (d !== null) return d
      }
      return null
    },
    destroy() {
      for (const s of sources) s.destroy()
    },
  }
}
