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
})
