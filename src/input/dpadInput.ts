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
