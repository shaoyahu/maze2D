/**
 * 虚拟摇杆的视觉 + 触摸面。
 *
 * 这个组件是 `createJoystickInput` 外面套的薄薄一层 React 外壳。
 * 底座元素上挂着指针监听器；摇杆球是一个子 `<div>`，我们通过
 * `onMove` 回调直接改它的 CSS transform（不在 touchmove 里
 * 触发 React 重渲染）。
 *
 * 组件通过 ref 把底层的 `InputSource` 暴露出去（`.current.input`），
 * 游戏循环读它的方式跟读键盘源一样。
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { createJoystickInput } from '../input/joystickInput'
import type { InputSource } from '../input/inputSource'
import './Joystick.css'

export interface JoystickHandle {
  /** 驱动这个摇杆的 `InputSource`；挂载前为 `null`。 */
  readonly input: InputSource | null
}

export const Joystick = forwardRef<JoystickHandle>(function Joystick(_props, ref) {
  const baseRef = useRef<HTMLDivElement | null>(null)
  const knobRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<InputSource | null>(null)

  useImperativeHandle(
    ref,
    () => ({
      get input() {
        return inputRef.current
      },
    }),
    [],
  )

  useEffect(() => {
    const base = baseRef.current
    const knob = knobRef.current
    if (!base || !knob) return
    // 摇杆球初始位于摇杆底座中心；我们用一个 CSS transform
    // 把它推到 base 半径的若干分之一处。
    const radius = () => base.offsetWidth / 2
    const src = createJoystickInput(base, undefined, {
      onMove(dx, dy) {
        const r = radius()
        // dy 为正代表北；CSS Y 正向是南，所以翻一下。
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
    <div className="joystick" ref={baseRef} aria-label="虚拟摇杆">
      <div className="joystick-knob" ref={knobRef} />
    </div>
  )
})

Joystick.displayName = 'Joystick'
