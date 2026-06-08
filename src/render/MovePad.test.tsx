/**
 * `MovePad` 摇杆模式的基础结构测试。
 *
 * 关注点:`MovePadHandle.input` 暴露的 `InputSource` 正确创建、
 * `read()` 在没触摸时返回 `null`、`destroy()` 在 unmount 时被调用,
 * 以及摇杆模式不渲染 4 键按钮。
 */
import { describe, expect, it, vi, afterEach } from 'vitest'
import { createRef } from 'react'
import { render } from '@testing-library/react'
import { MovePad, type MovePadHandle } from './MovePad'

/**
 * jsdom 没有 PointerEvent,用 MouseEvent + defineProperty 挂上 pointerId
 * （参考 src/input/dpadInput.test.ts:20-29 的同款 helper）。
 */
function firePointer(target: EventTarget, type: string) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true })
  Object.defineProperty(e, 'pointerId', { value: 1, configurable: true })
  target.dispatchEvent(e)
}

describe('MovePad (摇杆模式)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('初次挂载(mode=joystick)后 ref.current.input 非 null', () => {
    const ref = createRef<MovePadHandle>()
    render(<MovePad ref={ref} mode="joystick" />)
    expect(ref.current).not.toBeNull()
    expect(ref.current?.input).not.toBeNull()
  })

  it('在没触摸时 read() 返回 null', () => {
    const ref = createRef<MovePadHandle>()
    render(<MovePad ref={ref} mode="joystick" />)
    expect(ref.current?.input?.read()).toBe(null)
  })

  it('摇杆模式渲染了 .move-pad-knob 节点', () => {
    const { container } = render(<MovePad mode="joystick" />)
    expect(container.querySelector('.move-pad-knob')).not.toBeNull()
  })

  it('摇杆模式不渲染任何 [data-dir] 按钮', () => {
    const { container } = render(<MovePad mode="joystick" />)
    expect(container.querySelectorAll('[data-dir]').length).toBe(0)
  })

  it('unmount 时 destroy 被调', () => {
    const ref = createRef<MovePadHandle>()
    const { unmount } = render(<MovePad ref={ref} mode="joystick" />)
    const input = ref.current?.input
    const spy = vi.spyOn(input!, 'destroy')
    unmount()
    expect(spy).toHaveBeenCalled()
  })

  it('容器 role=application + 摇杆模式 aria-label,knob aria-hidden', () => {
    const { container } = render(<MovePad mode="joystick" />)
    const root = container.querySelector<HTMLDivElement>('.move-pad')!
    expect(root.getAttribute('role')).toBe('application')
    expect(root.getAttribute('aria-label')).toBe('虚拟摇杆,用手指拖动控制方向')
    const knob = container.querySelector<HTMLDivElement>('.move-pad-knob')!
    expect(knob.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('MovePad (4 键模式)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('初次挂载(mode=keys)后 ref.current.input 非 null', () => {
    const ref = createRef<MovePadHandle>()
    render(<MovePad ref={ref} mode="keys" />)
    expect(ref.current?.input).not.toBeNull()
  })

  it('在没按键时 read() 返回 null', () => {
    const ref = createRef<MovePadHandle>()
    render(<MovePad ref={ref} mode="keys" />)
    expect(ref.current?.input?.read()).toBe(null)
  })

  it('渲染了 4 个 [data-dir] 按钮', () => {
    const { container } = render(<MovePad mode="keys" />)
    const dirs = container.querySelectorAll('[data-dir]')
    expect(dirs.length).toBe(4)
    const values = Array.from(dirs).map((el) => el.getAttribute('data-dir')).sort()
    expect(values).toEqual(['E', 'N', 'S', 'W'])
  })

  it('不渲染 .move-pad-knob', () => {
    const { container } = render(<MovePad mode="keys" />)
    expect(container.querySelector('.move-pad-knob')).toBeNull()
  })

  it('触发 [data-dir="N"] 的 pointerdown 后 read() 返回 N', () => {
    const ref = createRef<MovePadHandle>()
    const { container } = render(<MovePad ref={ref} mode="keys" />)
    const btnN = container.querySelector<HTMLButtonElement>('[data-dir="N"]')!
    firePointer(btnN, 'pointerdown')
    expect(ref.current?.input?.read()).toBe('N')
  })

  it('unmount 时 destroy 被调', () => {
    const ref = createRef<MovePadHandle>()
    const { unmount } = render(<MovePad ref={ref} mode="keys" />)
    const input = ref.current?.input
    const spy = vi.spyOn(input!, 'destroy')
    unmount()
    expect(spy).toHaveBeenCalled()
  })

  it('容器 role=application + 4 键模式 aria-label;4 个 button 各自有方向 aria-label', () => {
    const { container } = render(<MovePad mode="keys" />)
    const root = container.querySelector<HTMLDivElement>('.move-pad')!
    expect(root.getAttribute('role')).toBe('application')
    expect(root.getAttribute('aria-label')).toBe('方向键,分别控制上下左右')
    const buttons = container.querySelectorAll<HTMLButtonElement>('.move-pad-key')
    expect(buttons.length).toBe(4)
    const labels = Array.from(buttons).map((b) => b.getAttribute('aria-label'))
    expect(labels).toEqual(['上', '右', '下', '左'])
  })
})

describe('MovePad (模式切换)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('joystick → keys:旧 input 被 destroy,新 input 非 null', () => {
    const ref = createRef<MovePadHandle>()
    const { rerender } = render(<MovePad ref={ref} mode="joystick" />)
    const oldInput = ref.current?.input
    const destroySpy = vi.spyOn(oldInput!, 'destroy')
    rerender(<MovePad ref={ref} mode="keys" />)
    expect(destroySpy).toHaveBeenCalled()
    expect(ref.current?.input).not.toBeNull()
    expect(ref.current?.input).not.toBe(oldInput)
  })

  it('keys → joystick:旧 input 被 destroy,新 input 非 null', () => {
    const ref = createRef<MovePadHandle>()
    const { rerender } = render(<MovePad ref={ref} mode="keys" />)
    const oldInput = ref.current?.input
    const destroySpy = vi.spyOn(oldInput!, 'destroy')
    rerender(<MovePad ref={ref} mode="joystick" />)
    expect(destroySpy).toHaveBeenCalled()
    expect(ref.current?.input).not.toBe(oldInput)
  })
})
