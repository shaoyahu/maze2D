/**
 * The visual + touch surface of the virtual joystick.
 *
 * This component is a thin React shell around `createJoystickInput`.
 * The base element holds the pointer listeners; the knob is a
 * child `<div>` whose CSS transform we mutate directly (no React
 * re-render per touchmove) via the `onMove` callback.
 *
 * The component exposes the underlying `InputSource` via a ref
 * (`.current.input`) so the game loop can read it the same way it
 * reads the keyboard source.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { createJoystickInput } from '../input/joystickInput'
import type { InputSource } from '../input/inputSource'
import './Joystick.css'

export interface JoystickHandle {
  /** The `InputSource` powering this joystick, or `null` before mount. */
  readonly input: InputSource | null
}

export const Joystick = forwardRef<JoystickHandle>(function Joystick(_props, ref) {
  const baseRef = useRef<HTMLDivElement | null>(null)
  const knobRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<InputSource | null>(null)

  useImperativeHandle(ref, () => ({
    get input() {
      return inputRef.current
    },
  }))

  useEffect(() => {
    const base = baseRef.current
    const knob = knobRef.current
    if (!base || !knob) return
    // The knob sits at the joystick's center; we move it with
    // a CSS transform that's a fraction of the base's radius.
    const radius = () => base.offsetWidth / 2
    const src = createJoystickInput(base, undefined, {
      onMove(dx, dy) {
        const r = radius()
        // dy is positive = north; CSS Y is positive = south, so flip.
        knob.style.transform = `translate(${dx * r}px, ${-dy * r}px)`
      },
    })
    inputRef.current = src
    return () => {
      src.destroy()
      inputRef.current = null
    }
  }, [])

  return (
    <div className="joystick" ref={baseRef} aria-label="Virtual joystick">
      <div className="joystick-knob" ref={knobRef} />
    </div>
  )
})
