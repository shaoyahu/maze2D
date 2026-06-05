import { describe, expect, it } from 'vitest'
import { joystickDirection, DEFAULT_JOYSTICK_CONFIG } from './joystickInput'

describe('joystickDirection — 轴选择', () => {
  it('死区内无论指向哪条轴都返回 null', () => {
    // 幅值都 < 0.25；任何方向都应该沉默。
    expect(joystickDirection(0.1, 0.1, null)).toBeNull()
    expect(joystickDirection(-0.2, 0, null)).toBeNull()
    expect(joystickDirection(0, -0.2, null)).toBeNull()
  })

  it('向量指向东时输出 E', () => {
    expect(joystickDirection(0.8, 0.1, null)).toBe('E')
  })

  it('向量指向西时输出 W', () => {
    expect(joystickDirection(-0.8, 0.1, null)).toBe('W')
  })

  it('在我们的约定下 dy > 0 表示北，输出 N', () => {
    expect(joystickDirection(0.1, 0.8, null)).toBe('N')
  })

  it('在我们的约定下 dy < 0 表示南，输出 S', () => {
    expect(joystickDirection(0.1, -0.8, null)).toBe('S')
  })

  it('当 |dx| == |dy| 时偏向横向（平局规则）', () => {
    expect(joystickDirection(0.5, 0.5, null)).toBe('E')
    expect(joystickDirection(-0.5, 0.5, null)).toBe('W')
  })
})

describe('joystickDirection — 滞后', () => {
  it('挑战者不够强时保持当前方向', () => {
    // 当前 E，若按纯轴判定应为 N。dx=0.5, dy=0.7 → |dy|>|dx| → raw=N。
    // curProj（E 是横向）= 0.5。newProj（N 是纵向）= 0.7。
    // 0.7 >= 1.5 * 0.5 = 0.75 → 不成立 → 维持 E。
    expect(joystickDirection(0.5, 0.7, 'E', DEFAULT_JOYSTICK_CONFIG)).toBe('E')
  })

  it('新方向显著更强时切换', () => {
    // 当前 E 但东向分量很弱，强劲的 N 把它推过门槛。
    // dx=0.10, dy=0.80 → raw=N。curProj=0.10, newProj=0.80。
    // 0.80 >= 1.5 * 0.10 = 0.15 → 切换到 N。
    expect(joystickDirection(0.1, 0.8, 'E', DEFAULT_JOYSTICK_CONFIG)).toBe('N')
  })

  it('幅值跌破死区时回落到 null', () => {
    // 原本持有 E，随后摇杆回中。
    expect(joystickDirection(0.8, 0, 'E')).toBe('E')
    expect(joystickDirection(0.1, 0.1, 'E')).toBeNull()
  })

  it('新方向与当前一致时不会触发切换', () => {
    // raw 与 current 同为 N，只是幅值不同。
    expect(joystickDirection(0.4, 0.9, 'N', DEFAULT_JOYSTICK_CONFIG)).toBe('N')
  })
})

describe('joystickDirection — 自定义配置', () => {
  it('遵守更大的死区', () => {
    const cfg = { deadzone: 0.5, hysteresisRatio: 1.5 }
    expect(joystickDirection(0.4, 0, null, cfg)).toBeNull()
    expect(joystickDirection(0.6, 0, null, cfg)).toBe('E')
  })

  it('hysteresisRatio = 1（关闭滞后）时直接跟随轴胜者', () => {
    // 关闭滞后后，任意胜出轴都可以立刻接管。
    expect(joystickDirection(0.5, 0.51, 'E', { deadzone: 0, hysteresisRatio: 1 })).toBe('N')
  })

  it('更大的滞后比要求更强的推力才能切换', () => {
    const cfg = { deadzone: 0, hysteresisRatio: 3 }
    // 当前 E（投影 = |dx| = 0.5）。raw = N（投影 = |dy| = 0.5）。
    // 0.5 >= 3 * 0.5 = 1.5 → 不成立 → 留在 E。
    expect(joystickDirection(0.5, 0.5, 'E', cfg)).toBe('E')
    // 把 dy 抬到 2.0 → 投影 = 2.0。2.0 >= 1.5 → 切换。
    expect(joystickDirection(0.5, 2.0, 'E', cfg)).toBe('N')
  })
})
