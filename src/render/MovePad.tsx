/**
 * 移动控件的统一外壳。
 *
 * 这个组件根据 `mode` 在两套控件间切换:
 *   - `joystick`:渲染底座 + 摇杆球,挂上 `createJoystickInput`,
 *     并通过 `onMove` 回调把摇杆球的位移直接写到 CSS transform
 *     上 —— 不触发 React 重渲染。
 *   - `keys`:渲染 4 个 `[data-dir]` 按钮,挂上 `createDpadInput`,
 *     走 4 键 D-pad 模式(参考 `dpadInput.ts`)。
 *
 * 不管走哪个分支,游戏循环都通过 `ref.current.input.read()`
 * 读方向 —— 输入源对外是统一的。
 *
 * 模式切换时 `useEffect` 会重新跑,旧输入源在清理函数里被
 * `destroy()`,新输入源接上。
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import type { InputSource } from '../input/inputSource'
import { createJoystickInput } from '../input/joystickInput'
import { createDpadInput } from '../input/dpadInput'
import type { MoveMode } from '../app/store/settings'
import './MovePad.css'

export interface MovePadHandle {
  /** 驱动当前控件的 `InputSource`;挂载前为 `null`。 */
  readonly input: InputSource | null
}

export interface MovePadProps {
  mode: MoveMode
}

export const MovePad = forwardRef<MovePadHandle, MovePadProps>(function MovePad(
  { mode },
  ref,
) {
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
    if (!base) return
    let src: InputSource | null = null

    if (mode === 'joystick') {
      const knob = knobRef.current
      if (!knob) return
      const radius = (): number => base.offsetWidth / 2
      src = createJoystickInput(base, undefined, {
        onMove(dx, dy) {
          const r = radius()
          // dy 为正代表北;CSS Y 正向是南,所以翻一下。
          knob.style.transform = `translate(${dx * r}px, ${-dy * r}px)`
        },
      })
    } else {
      // mode === 'keys'
      src = createDpadInput(base)
    }

    inputRef.current = src
    return () => {
      src?.destroy()
      inputRef.current = null
    }
  }, [mode])

  return (
    <div
      className="move-pad"
      ref={baseRef}
      role="application"
      aria-label={mode === 'joystick' ? '虚拟摇杆,用手指拖动控制方向' : '方向键,分别控制上下左右'}
    >
      {mode === 'joystick' ? (
        <div className="move-pad-knob" ref={knobRef} aria-hidden="true" />
      ) : (
        <>
          <button className="move-pad-key move-pad-key--n" data-dir="N" type="button" aria-label="上">↑</button>
          <button className="move-pad-key move-pad-key--e" data-dir="E" type="button" aria-label="右">→</button>
          <button className="move-pad-key move-pad-key--s" data-dir="S" type="button" aria-label="下">↓</button>
          <button className="move-pad-key move-pad-key--w" data-dir="W" type="button" aria-label="左">←</button>
        </>
      )}
    </div>
  )
})

MovePad.displayName = 'MovePad'
