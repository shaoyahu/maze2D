/**
 * 键盘 `InputSource`。把方向键 + WASD 映射到基本方向，并暴露当前
 * 按住的方向。
 *
 * "方向"语义：同时按住多个键时，返回最近按下的那个。游戏循环的
 * 补间锁意味着它只在移动间隙被查询，所以玩家绝不会从一次陈旧输入
 * 出现可见的瞬移。
 */
import { useEffect, useRef, type MutableRefObject } from 'react'
import type { Direction } from '@game/types'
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

/** 构造一个键盘输入源。传入 `Document` 是为了让该函数可测。 */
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
    // 阻止方向键滚动页面。
    if (e.key.startsWith('Arrow')) e.preventDefault()
  }
  const onUp = (e: KeyboardEvent) => {
    const d = KEY_TO_DIR[e.key]
    if (!d) return
    held.delete(d)
    const i = order.indexOf(d)
    if (i >= 0) order.splice(i, 1)
  }
  // 失焦时清空按键：避免切到别的窗口/标签再回来时玩家被"卡
  // 在"某个方向上。这里挂多份监听覆盖不同"焦点离开"场景：
  //   - `document.focusout`：焦点切到同文档其他元素 / iframe
  //   - `document.visibilitychange`：标签被切到后台
  //   - `window.blur`：整个窗口失焦（切到别的应用）
  // 原版只听 `window.blur`，焦点切到页内 iframe 时不会触发、
  // held 状态残留，玩家会持续沿按住方向漂移。
  const onBlur = () => {
    held.clear()
    order.length = 0
  }
  doc.addEventListener('keydown', onDown)
  doc.addEventListener('keyup', onUp)
  doc.addEventListener('focusout', onBlur)
  doc.addEventListener('visibilitychange', onBlur)
  if (typeof window !== 'undefined') {
    window.addEventListener('blur', onBlur)
  }

  const baseDestroy = source.destroy
  source.destroy = () => {
    baseDestroy()
    doc.removeEventListener('keydown', onDown)
    doc.removeEventListener('keyup', onUp)
    doc.removeEventListener('focusout', onBlur)
    doc.removeEventListener('visibilitychange', onBlur)
    if (typeof window !== 'undefined') {
      window.removeEventListener('blur', onBlur)
    }
  }
  return source
}

/**
 * 在调用组件的生命周期内挂载一个键盘 `InputSource` 的 React hook。
 * 直接返回底层的 React ref，让调用方拿到标准的 `MutableRefObject`
 * 形状（并能直接读 `keyboardRef.current`，无需重新打类型）。
 */
export function useKeyboardInput(): MutableRefObject<InputSource | null> {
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
