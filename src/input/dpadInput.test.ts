import { describe, expect, it } from 'vitest'
import { createDpadInput, dpadDirection } from './dpadInput'

/**
 * 构造一个装有 4 个 [data-dir] 按钮的容器 div，
 * 挂到 document.body，返回容器 + 4 个按钮引用 + 触发函数。
 */
function mountDpad() {
  const el = document.createElement('div')
  for (const dir of ['N', 'E', 'S', 'W'] as const) {
    const btn = document.createElement('button')
    btn.setAttribute('data-dir', dir)
    btn.textContent = dir
    el.appendChild(btn)
  }
  document.body.appendChild(el)
  return { el, buttons: el.querySelectorAll<HTMLButtonElement>('button[data-dir]') }
}

function firePointer(
  target: EventTarget,
  type: 'pointerdown' | 'pointerup' | 'pointercancel' | 'pointerleave',
) {
  // jsdom 没有 PointerEvent；用 MouseEvent + defineProperty 挂上 pointerId
  // （项目里 useViewportGestures.test.tsx 也是这么做的）。
  const e = new MouseEvent(type, { bubbles: true, cancelable: true })
  Object.defineProperty(e, 'pointerId', { value: 1, configurable: true })
  target.dispatchEvent(e)
}

describe('dpadDirection', () => {
  it('空集合返回 null', () => {
    expect(dpadDirection(new Set())).toBe(null)
  })

  it('仅 N 按下 → N', () => {
    expect(dpadDirection(new Set(['N']))).toBe('N')
  })

  it('仅 E 按下 → E', () => {
    expect(dpadDirection(new Set(['E']))).toBe('E')
  })

  it('仅 S 按下 → S', () => {
    expect(dpadDirection(new Set(['S']))).toBe('S')
  })

  it('仅 W 按下 → W', () => {
    expect(dpadDirection(new Set(['W']))).toBe('W')
  })

  it('N + E 同按 → N（优先级最高）', () => {
    expect(dpadDirection(new Set(['N', 'E']))).toBe('N')
  })

  it('E + S 同按 → E', () => {
    expect(dpadDirection(new Set(['E', 'S']))).toBe('E')
  })

  it('S + W 同按 → S', () => {
    expect(dpadDirection(new Set(['S', 'W']))).toBe('S')
  })

  it('W + N 同按 → N', () => {
    expect(dpadDirection(new Set(['W', 'N']))).toBe('N')
  })

  it('四个方向全按 → N', () => {
    expect(dpadDirection(new Set(['N', 'E', 'S', 'W']))).toBe('N')
  })
})

describe('createDpadInput', () => {
  it('pointerdown 后 read() 返回对应方向', () => {
    const { el, buttons } = mountDpad()
    const src = createDpadInput(el)
    firePointer(buttons[0]!, 'pointerdown') // N
    expect(src.read()).toBe('N')
    src.destroy()
    el.remove()
  })

  it('pointerup 后 read() 返回 null', () => {
    const { el, buttons } = mountDpad()
    const src = createDpadInput(el)
    firePointer(buttons[0]!, 'pointerdown')
    expect(src.read()).toBe('N')
    firePointer(buttons[0]!, 'pointerup')
    expect(src.read()).toBe(null)
    src.destroy()
    el.remove()
  })

  it('多键同按时 read() 按优先级返回 N；松开 N 后返回 E', () => {
    const { el, buttons } = mountDpad()
    const src = createDpadInput(el)
    firePointer(buttons[0]!, 'pointerdown') // N
    firePointer(buttons[1]!, 'pointerdown') // E
    expect(src.read()).toBe('N')
    firePointer(buttons[0]!, 'pointerup') // 松开 N
    expect(src.read()).toBe('E')
    src.destroy()
    el.remove()
  })

  it('pointercancel 也会从 pressed 集合中删除', () => {
    const { el, buttons } = mountDpad()
    const src = createDpadInput(el)
    firePointer(buttons[0]!, 'pointerdown')
    expect(src.read()).toBe('N')
    firePointer(buttons[0]!, 'pointercancel')
    expect(src.read()).toBe(null)
    src.destroy()
    el.remove()
  })

  it('destroy 之后 pointerdown 不再更新 read()', () => {
    const { el, buttons } = mountDpad()
    const src = createDpadInput(el)
    src.destroy()
    firePointer(buttons[0]!, 'pointerdown')
    expect(src.read()).toBe(null)
    el.remove()
  })

  it('多次 destroy 安全', () => {
    const { el } = mountDpad()
    const src = createDpadInput(el)
    src.destroy()
    expect(() => src.destroy()).not.toThrow()
    el.remove()
  })
})
