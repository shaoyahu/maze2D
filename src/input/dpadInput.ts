/**
 * 4 键 (D-pad) 输入源。
 *
 * 与 `joystickInput.ts` 对称，提供:
 *   - `dpadDirection(pressed)` 纯函数:根据当前按下的方向集合
 *     决定应该输出的 `Direction`（多指同按时按固定优先级
 *     `N > E > S > W`）。
 *   - `createDpadInput(el)` DOM 粘合层:把 4 个 `[data-dir]`
 *     按钮的 pointer 事件转成 `InputSource`。
 *
 * 把纯函数与 DOM 粘合层分离，让方向决策逻辑可独立单测。
 */
import type { InputSource } from './inputSource'
import type { Direction } from '@game/types'

const PRIORITY: readonly Direction[] = ['N', 'E', 'S', 'W']

/**
 * 给定当前按下的方向集合，返回应当输出的方向。
 *
 * - `pressed.size === 0` → `null`（无输入）
 * - 1 个：返回该方向
 * - 多个：按 `N > E > S > W` 优先级选第一个出现的
 *
 * 与 `useKeyboardInput` 的 last-pressed 行为不同：4 键没有"按下
 * 顺序"信号（4 个独立按钮的 pointerdown），所以采用确定性
 * 优先级，避免多指同按时方向在两帧之间跳。
 */
export function dpadDirection(pressed: ReadonlySet<Direction>): Direction | null {
  for (const d of PRIORITY) {
    if (pressed.has(d)) return d
  }
  return null
}

/**
 * 在 `el` 内查找所有 `[data-dir]` 按钮（值为 `N` / `E` / `S` / `W`），并
 * 把它们的 pointer 事件转成 `InputSource`。
 *
 * 4 个按钮都是独立的触摸目标 — 不调 `setPointerCapture`（不需要
 * 跨边界追踪）；每个按钮自己处理自己的 pointerdown / up / cancel /
 * leave。`pressed` 集合在任意按钮的 pointerdown 时加上、在 up /
 * cancel / leave 时删去；`read()` 委托给 `dpadDirection`。
 *
 * 与 `createJoystickInput` 相比：d-pad 没有轴 / 死区 / 滞后 / 拖动
 * 跟踪，逻辑上只是一个 `Set<Direction>` 的增删。
 */
export function createDpadInput(el: HTMLElement): InputSource {
  const pressed = new Set<Direction>()

  // 把 el 上某 button 的 data-dir 解析为 Direction（带守卫：未知值忽略）。
  const readDir = (target: EventTarget | null): Direction | null => {
    if (!(target instanceof HTMLElement)) return null
    const v = target.getAttribute('data-dir')
    if (v === 'N' || v === 'E' || v === 'S' || v === 'W') return v
    return null
  }

  const onDown = (e: PointerEvent) => {
    const d = readDir(e.target)
    if (d) pressed.add(d)
  }
  const onUp = (e: PointerEvent) => {
    const d = readDir(e.target)
    if (d) pressed.delete(d)
  }
  // pointercancel / pointerleave 也算松开（系统撤销 / 指针滑出按钮）。
  const onCancel = (e: PointerEvent) => {
    const d = readDir(e.target)
    if (d) pressed.delete(d)
  }

  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onCancel)
  el.addEventListener('pointerleave', onCancel)

  let destroyed = false

  const source: InputSource = {
    read() {
      if (destroyed) return null
      return dpadDirection(pressed)
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onCancel)
      el.removeEventListener('pointerleave', onCancel)
      pressed.clear()
    },
  }
  return source
}
