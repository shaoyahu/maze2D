/**
 * Keyboard `InputSource`. Maps the arrow keys + WASD to cardinal
 * directions and exposes whichever direction is currently held.
 *
 * "Direction" semantics: when multiple keys are held we return the
 * most recently pressed one. The game loop's tween lock means this
 * is only consulted between moves, so the player never visibly jumps
 * from a stale input.
 */
import { useEffect, useRef } from 'react'
import type { Direction } from '../game/types'
import type { InputSource } from './inputSource'

const KEY_TO_DIR: Record<string, Direction> = {
  ArrowUp: 'N',
  w: 'N',
  W: 'N',
  ArrowDown: 'S',
  s: 'S',
  S: 'S',
  ArrowLeft: 'W',
  a: 'W',
  A: 'W',
  ArrowRight: 'E',
  d: 'E',
  D: 'E',
}

/** Build a keyboard input source. Pass a `Document` to make this testable. */
export function createKeyboardInput(
  doc: Document | null = typeof document !== 'undefined' ? document : null,
): InputSource {
  const held = new Set<Direction>()
  const order: Direction[] = []

  const source: InputSource = {
    read() {
      if (order.length === 0) return null
      return order[order.length - 1] as Direction
    },
    destroy() {
      held.clear()
      order.length = 0
    },
  }

  if (!doc) return source

  const onDown = (e: KeyboardEvent) => {
    const d = KEY_TO_DIR[e.key]
    if (!d) return
    if (!held.has(d)) {
      held.add(d)
      order.push(d)
    }
    // Stop arrow keys from scrolling the page.
    if (e.key.startsWith('Arrow')) e.preventDefault()
  }
  const onUp = (e: KeyboardEvent) => {
    const d = KEY_TO_DIR[e.key]
    if (!d) return
    held.delete(d)
    const i = order.indexOf(d)
    if (i >= 0) order.splice(i, 1)
  }
  // Clear keys on blur so a player who alt-tabs doesn't end up
  // "stuck" moving when they come back.
  const onBlur = () => {
    held.clear()
    order.length = 0
  }
  doc.addEventListener('keydown', onDown)
  doc.addEventListener('keyup', onUp)
  window.addEventListener('blur', onBlur)

  const baseDestroy = source.destroy
  source.destroy = () => {
    baseDestroy()
    doc.removeEventListener('keydown', onDown)
    doc.removeEventListener('keyup', onUp)
    window.removeEventListener('blur', onBlur)
  }
  return source
}

/**
 * React hook that mounts a keyboard `InputSource` for the lifetime
 * of the calling component. Returns a ref-style getter so the game
 * loop can read it without forcing re-renders.
 */
export function useKeyboardInput(): { current: InputSource | null } {
  const ref = useRef<InputSource | null>(null)
  useEffect(() => {
    const src = createKeyboardInput()
    ref.current = src
    return () => {
      src.destroy()
      ref.current = null
    }
  }, [])
  return ref
}
