/**
 * Virtual joystick.
 *
 * The pure direction-decision function (`joystickDirection`) is
 * separated from the DOM glue (`createJoystickInput`) so it can be
 * unit-tested without jsdom. The two pieces share the same
 * semantics:
 *
 *   1. **Deadzone.** A vector whose magnitude is below `deadzone`
 *      produces no input at all. Without this, a centered stick
 *      would randomly fire directions.
 *   2. **Axis snap.** A 2D vector is reduced to one of four
 *      cardinal directions by comparing `|dx|` and `|dy|`.
 *   3. **Hysteresis.** Once a direction is locked in, switching to
 *      a new one requires the new axis to be materially stronger
 *      than the old (`hysteresisRatio`, default 1.5x). This stops
 *      the stick from flickering between N and W near the diagonal.
 *
 * `dy` is positive in the **north** direction — opposite of DOM
 * coordinates, which the input source flips internally before
 * calling the pure function.
 */
import type { InputSource } from './inputSource'
import type { Direction } from '../game/types'
import { tryVibrate } from '../util/haptics'

export interface JoystickConfig {
  /** Magnitudes strictly below this are silent. Normalized to the
   *  joystick's radius, so `0.25` means 25% of the radius. */
  readonly deadzone: number
  /** A new direction must be at least this multiple stronger than
   *  the current one to take over. `1.5` means 50% more axis
   *  projection. `1.0` disables hysteresis. */
  readonly hysteresisRatio: number
}

export const DEFAULT_JOYSTICK_CONFIG: JoystickConfig = {
  deadzone: 0.25,
  hysteresisRatio: 1.5,
}

/**
 * Decide the direction a joystick is currently pointing at, given
 * a normalized offset from the stick's center (`dy` positive =
 * north) and the direction we were already emitting (for
 * hysteresis).
 *
 * Returns `null` for "inside the deadzone" or "between two
 * directions and not strong enough to switch."
 */
export function joystickDirection(
  dx: number,
  dy: number,
  current: Direction | null,
  config: JoystickConfig = DEFAULT_JOYSTICK_CONFIG,
): Direction | null {
  const mag = Math.sqrt(dx * dx + dy * dy)
  if (mag < config.deadzone) return null

  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  // Tie-break: when |dx| == |dy| exactly, prefer horizontal. This
  // matters mostly for tests that pick coordinates on the diagonals.
  const raw: Direction =
    ax >= ay ? (dx >= 0 ? 'E' : 'W') : dy >= 0 ? 'N' : 'S'

  if (current === null) return raw
  if (current === raw) return raw

  // Hysteresis: project onto each candidate's axis and require the
  // challenger to be `hysteresisRatio`× larger.
  const curProj = current === 'N' || current === 'S' ? ay : ax
  const newProj = raw === 'N' || raw === 'S' ? ay : ax
  return newProj >= config.hysteresisRatio * curProj ? raw : current
}

export interface JoystickCallbacks {
  /**
   * Called on every pointer move (and at the start of a press)
   * with the *clamped, normalized* offset. `dy` is positive in
   * the north direction. Receives `(0, 0)` on release.
   *
   * Implementations can use this to drive a CSS transform on a
   * "knob" element without re-rendering React.
   */
  onMove?: (dx: number, dy: number) => void
}

/**
 * Build an `InputSource` that reads a touch / mouse-driven virtual
 * joystick attached to `el`. Listens for pointer events on `el`
 * and `setPointerCapture`s to follow drags off-element.
 *
 * `el` should be the base of the joystick (the circle the user
 * touches); the knob is whatever DOM node the caller wires up via
 * `onMove`.
 */
export function createJoystickInput(
  el: HTMLElement,
  config: JoystickConfig = DEFAULT_JOYSTICK_CONFIG,
  callbacks: JoystickCallbacks = {},
): InputSource {
  let active = false
  let pointerId: number | null = null
  let dx = 0
  let dy = 0
  let current: Direction | null = null

  const computeOffset = (clientX: number, clientY: number): { dx: number; dy: number } => {
    const r = el.getBoundingClientRect()
    // Normalize to [-1, 1] with dy flipped so positive is north.
    const nx = (clientX - (r.left + r.width / 2)) / (r.width / 2)
    const ny = -((clientY - (r.top + r.height / 2)) / (r.height / 2))
    const mag = Math.sqrt(nx * nx + ny * ny)
    if (mag > 1) {
      return { dx: nx / mag, dy: ny / mag }
    }
    return { dx: nx, dy: ny }
  }

  const update = (clientX: number, clientY: number) => {
    const o = computeOffset(clientX, clientY)
    dx = o.dx
    dy = o.dy
    const prev = current
    current = joystickDirection(dx, dy, current, config)
    // First-engage haptic: a short tap when the user first
    // commits a direction (null -> non-null). Skipped on
    // direction changes mid-press so the phone doesn't buzz
    // every time you swing the stick from N to E.
    if (prev === null && current !== null) {
      tryVibrate(8)
    }
    callbacks.onMove?.(dx, dy)
  }

  const release = () => {
    active = false
    pointerId = null
    dx = 0
    dy = 0
    current = null
    callbacks.onMove?.(0, 0)
  }

  const onDown = (e: PointerEvent) => {
    if (active) return
    active = true
    pointerId = e.pointerId
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      // setPointerCapture can throw if the pointer is already
      // released synchronously; ignore — the next move/up will
      // still arrive and finalize state.
    }
    update(e.clientX, e.clientY)
    e.preventDefault()
  }
  const onMove = (e: PointerEvent) => {
    if (!active || e.pointerId !== pointerId) return
    update(e.clientX, e.clientY)
    e.preventDefault()
  }
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    release()
    e.preventDefault()
  }
  // If the OS revokes the pointer (gesture, palm rejection), make
  // sure we don't think it's still held.
  const onCancel = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    release()
  }

  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onCancel)
  // Stop the browser from treating the joystick area as a scroll
  // target on touch devices.
  el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false })
  el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false })

  const source: InputSource = {
    read() {
      if (!active) return null
      return current
    },
    destroy() {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onCancel)
      active = false
      pointerId = null
      dx = 0
      dy = 0
      current = null
    },
  }
  return source
}
