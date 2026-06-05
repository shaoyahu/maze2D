/**
 * 每个输入源都要实现的契约。
 *
 * 游戏循环不关心输入来自键盘、虚拟摇杆、手柄还是自动化测试 —— 它
 * 每帧只调 `read()`，得到一个方向（或 null）。
 *
 * `destroy()` 释放所有监听器。实现通常在 `useEffect` 中创建，并在
 * 清理函数中销毁。
 */
import type { Direction } from '@game/types'

export interface InputSource {
  /**
   * 玩家当前想走的方向；若本帧没有输入则返回 `null`。
   * 长按的键盘按键在它被按住期间每一帧都算作输入。
   */
  read(): Direction | null
  /** 释放底层所有监听器 / 句柄。多次调用安全。 */
  destroy(): void
}
