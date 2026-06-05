/**
 * 把多个 `InputSource` 合成一个。
 *
 * 每帧按顺序读各路源，返回第一个非 null 的方向。`destroy()` 会转发
 * 给所有源，所以无论合成了多少路，清理只需一次调用。
 *
 * 顺序是有意义的：当键盘和摇杆同时活跃时，第一个源胜出。实际玩家
 * 一次只用一种输入，所以这很少被察觉 —— 但在 App 里按 `[键盘, 摇杆]`
 * 这个约定传的话，在桌面上键盘始终是规范输入，摇杆只在键盘空闲
 * 时才贡献方向。
 */
import type { InputSource } from './inputSource'
import type { Direction } from '@game/types'

export function aggregateInput(sources: readonly InputSource[]): InputSource {
  return {
    read(): Direction | null {
      for (const s of sources) {
        const d = s.read()
        if (d !== null) return d
      }
      return null
    },
    destroy() {
      for (const s of sources) s.destroy()
    },
  }
}
