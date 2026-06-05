/**
 * 虚拟摇杆。
 *
 * 纯方向决策函数（`joystickDirection`）与 DOM 粘合层（`createJoystickInput`）
 * 分离，这样无需 jsdom 也能对它做单元测试。两部分共享同一套语义：
 *
 *   1. **死区。** 长度低于 `deadzone` 的向量不产生任何输入。没有
 *      这一项，居中的摇杆会随机触发方向。
 *   2. **轴吸附。** 二维向量按 `|dx|` 和 `|dy|` 的大小归约成四个
 *      基本方向之一。
 *   3. **滞后。** 一旦锁定了某个方向，要切换到新方向必须让新方向
 *      的轴投影明显强于旧的（`hysteresisRatio`，默认 1.5×）。
 *      这避免了摇杆在 N 和 W 之间跳来跳去。
 *
 * `dy` 朝**北**为正 —— 与 DOM 坐标系相反；输入源内部会翻转后再
 * 调这个纯函数。
 */
import type { InputSource } from './inputSource'
import type { Direction } from '@game/types'
import { tryVibrate } from '../util/haptics'

export interface JoystickConfig {
  /** 严格小于该值的幅值视为无声。以摇杆半径归一化，`0.25` 即半径的 25%。 */
  readonly deadzone: number
  /** 新方向的轴投影必须至少是当前方向的这个倍数才能接管。
   *  `1.5` 表示多 50% 的轴投影。`1.0` 即关闭滞后。 */
  readonly hysteresisRatio: number
}

export const DEFAULT_JOYSTICK_CONFIG: JoystickConfig = {
  deadzone: 0.25,
  hysteresisRatio: 1.5,
}

/**
 * 给定摇杆中心归一化偏移（`dy` 北为正）以及我们当前正在输出的方向
 * （用于滞后），决定摇杆当前所指的方向。
 *
 * 在以下情况返回 `null`：
 *   - 落在死区内，或
 *   - 介于两个方向之间，且强度不足以切换。
 */
export function joystickDirection(
  dx: number,
  dy: number,
  current: Direction | null,
  config: JoystickConfig = DEFAULT_JOYSTICK_CONFIG,
): Direction | null {
  const mag = Math.sqrt(dx * dx + dy * dy)
  if (mag < config.deadzone) return null

  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  // 平局规则：当 |dx| == |dy| 时偏向横向。这主要影响挑在斜线上的测试坐标。
  const raw: Direction =
    ax >= ay ? (dx >= 0 ? 'E' : 'W') : dy >= 0 ? 'N' : 'S'

  if (current === null) return raw
  if (current === raw) return raw

  // 滞后：把向量投影到每个候选方向的轴上，要求挑战者至少
  // 是当前方向的 `hysteresisRatio` 倍才能接管。
  const curProj = current === 'N' || current === 'S' ? ay : ax
  const newProj = raw === 'N' || raw === 'S' ? ay : ax
  return newProj >= config.hysteresisRatio * curProj ? raw : current
}

export interface JoystickCallbacks {
  /**
   * 每次指针移动（以及按下开始时）都会以**夹紧后归一化**的偏移
   * 调用。`dy` 在此以北为正。松开时收到 `(0, 0)`。
   *
   * 实现可以用它在"摇杆球"DOM 节点上驱动 CSS transform，避免
   * 重新渲染 React。
   */
  onMove?: (dx: number, dy: number) => void
}

/**
 * 构造一个 `InputSource`，从挂在 `el` 上的触屏 / 鼠标虚拟摇杆读取
 * 输入。监听 `el` 上的 pointer 事件，并 `setPointerCapture` 以跟随
 * 出元素的拖动。
 *
 * `el` 应该是摇杆的底座（用户触摸的那个圆）；摇杆球则由调用方
 * 通过 `onMove` 自行接线。
 */
export function createJoystickInput(
  el: HTMLElement,
  config: JoystickConfig = DEFAULT_JOYSTICK_CONFIG,
  callbacks: JoystickCallbacks = {},
): InputSource {
  let active = false
  let pointerId: number | null = null
  let dx = 0
  let dy = 0
  let current: Direction | null = null

  const computeOffset = (clientX: number, clientY: number): { dx: number; dy: number } => {
    const r = el.getBoundingClientRect()
    // 归一化到 [-1, 1]，dy 翻转使北为正。
    const nx = (clientX - (r.left + r.width / 2)) / (r.width / 2)
    const ny = -((clientY - (r.top + r.height / 2)) / (r.height / 2))
    const mag = Math.sqrt(nx * nx + ny * ny)
    if (mag > 1) {
      return { dx: nx / mag, dy: ny / mag }
    }
    return { dx: nx, dy: ny }
  }

  const update = (clientX: number, clientY: number) => {
    const o = computeOffset(clientX, clientY)
    dx = o.dx
    dy = o.dy
    const prev = current
    current = joystickDirection(dx, dy, current, config)
    // 首次触发震动：用户首次提交一个方向（null -> 非 null）时短震一下。
    // 中途切换方向不震，避免每次从 N 摇到 E 都让手机嗡嗡响。
    if (prev === null && current !== null) {
      tryVibrate(8)
    }
    callbacks.onMove?.(dx, dy)
  }

  const release = () => {
    // 先释放 pointer capture —— 否则 React 19 严格模式双挂载 /
    // HMR 时若元素没干净 unmount，capture 会残留在 `el` 上，
    // 下一个 `setPointerCapture` 可能抛错或行为异常。
    if (pointerId !== null) {
      try {
        el.releasePointerCapture(pointerId)
      } catch {
        // capture 已被浏览器自动释放（pointerup 先行）—— 忽略。
      }
    }
    active = false
    pointerId = null
    dx = 0
    dy = 0
    current = null
    callbacks.onMove?.(0, 0)
  }

  const onDown = (e: PointerEvent) => {
    if (active) return
    active = true
    pointerId = e.pointerId
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      // 当指针已同步释放时 `setPointerCapture` 会抛 —— 忽略；后续
      // 的 move/up 仍会到来，状态会照常收尾。
    }
    update(e.clientX, e.clientY)
    e.preventDefault()
  }
  const onMove = (e: PointerEvent) => {
    if (!active || e.pointerId !== pointerId) return
    update(e.clientX, e.clientY)
    e.preventDefault()
  }
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    release()
    e.preventDefault()
  }
  // 如果系统撤销了指针（手势、掌根拒绝），确保不再以为它还被按住。
  const onCancel = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    release()
  }

  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onCancel)
  // 阻止浏览器在触屏设备上把摇杆区域当滚动目标。两个处理器都命名了，
  // 以便 `destroy` 移除 —— 否则它们会在 HMR / StrictMode 重挂载中
  // 累积，并永久禁用摇杆区域的页面滚动。
  const onTouchStart = (e: TouchEvent): void => {
    e.preventDefault()
  }
  const onTouchMove = (e: TouchEvent): void => {
    e.preventDefault()
  }
  el.addEventListener('touchstart', onTouchStart, { passive: false })
  el.addEventListener('touchmove', onTouchMove, { passive: false })

  const source: InputSource = {
    read() {
      if (!active) return null
      return current
    },
    destroy() {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onCancel)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      active = false
      pointerId = null
      dx = 0
      dy = 0
      current = null
    },
  }
  return source
}
