/**
 * The contract every input source implements.
 *
 * The game loop doesn't care whether input comes from the keyboard,
 * a virtual joystick, a gamepad, or an automated test — it just
 * calls `read()` each frame and gets a direction (or null).
 *
 * `destroy()` releases any listeners. Implementations are typically
 * created in a `useEffect` and destroyed in the cleanup.
 */
import type { Direction } from '../game/types'

export interface InputSource {
  /**
   * The direction the player is currently trying to move, or `null`
   * for "no input this frame". A held keyboard key counts as input
   * for every frame the key is held.
   */
  read(): Direction | null
  /** Release any underlying listeners / handles. Idempotent. */
  destroy(): void
}
