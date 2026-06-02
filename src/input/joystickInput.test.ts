import { describe, expect, it } from 'vitest'
import { joystickDirection, DEFAULT_JOYSTICK_CONFIG } from './joystickInput'

describe('joystickDirection — axis selection', () => {
  it('returns null inside the deadzone regardless of axis', () => {
    // All magnitudes < 0.25; any axis should be silent.
    expect(joystickDirection(0.1, 0.1, null)).toBeNull()
    expect(joystickDirection(-0.2, 0, null)).toBeNull()
    expect(joystickDirection(0, -0.2, null)).toBeNull()
  })

  it('emits E when the vector points east', () => {
    expect(joystickDirection(0.8, 0.1, null)).toBe('E')
  })

  it('emits W when the vector points west', () => {
    expect(joystickDirection(-0.8, 0.1, null)).toBe('W')
  })

  it('emits N when the vector points north (dy > 0 in our convention)', () => {
    expect(joystickDirection(0.1, 0.8, null)).toBe('N')
  })

  it('emits S when the vector points south (dy < 0 in our convention)', () => {
    expect(joystickDirection(0.1, -0.8, null)).toBe('S')
  })

  it('prefers horizontal when |dx| == |dy| (tie-break rule)', () => {
    expect(joystickDirection(0.5, 0.5, null)).toBe('E')
    expect(joystickDirection(-0.5, 0.5, null)).toBe('W')
  })
})

describe('joystickDirection — hysteresis', () => {
  it('keeps the current direction when the challenger is too weak', () => {
    // Currently E, raw would be N. dx=0.5, dy=0.7 → |dy|>|dx| → raw=N.
    // curProj (E is horizontal) = 0.5. newProj (N is vertical) = 0.7.
    // 0.7 >= 1.5 * 0.5 = 0.75 → false → keep E.
    expect(joystickDirection(0.5, 0.7, 'E', DEFAULT_JOYSTICK_CONFIG)).toBe('E')
  })

  it('switches when the new direction is materially stronger', () => {
    // Currently E with weak east. Strong N pushes it over.
    // dx=0.10, dy=0.80 → raw=N. curProj=0.10, newProj=0.80.
    // 0.80 >= 1.5 * 0.10 = 0.15 → switch to N.
    expect(joystickDirection(0.1, 0.8, 'E', DEFAULT_JOYSTICK_CONFIG)).toBe('N')
  })

  it('falls back to null when the magnitude drops below the deadzone', () => {
    // Holding E, then the stick is recentered.
    expect(joystickDirection(0.8, 0, 'E')).toBe('E')
    expect(joystickDirection(0.1, 0.1, 'E')).toBeNull()
  })

  it('does not switch when the new direction is the same as current', () => {
    // Both raw and current are N, just different magnitudes.
    expect(joystickDirection(0.4, 0.9, 'N', DEFAULT_JOYSTICK_CONFIG)).toBe('N')
  })
})

describe('joystickDirection — custom config', () => {
  it('respects a larger deadzone', () => {
    const cfg = { deadzone: 0.5, hysteresisRatio: 1.5 }
    expect(joystickDirection(0.4, 0, null, cfg)).toBeNull()
    expect(joystickDirection(0.6, 0, null, cfg)).toBe('E')
  })

  it('respects hysteresisRatio = 1 (no hysteresis)', () => {
    // With no hysteresis, any winning axis takes over.
    expect(joystickDirection(0.5, 0.51, 'E', { deadzone: 0, hysteresisRatio: 1 })).toBe('N')
  })

  it('requires stronger push with a larger hysteresis ratio', () => {
    const cfg = { deadzone: 0, hysteresisRatio: 3 }
    // Currently E (projection = |dx| = 0.5). Raw = N (projection = |dy| = 0.5).
    // 0.5 >= 3 * 0.5 = 1.5 → false → stay on E.
    expect(joystickDirection(0.5, 0.5, 'E', cfg)).toBe('E')
    // Bump dy to 2.0 → projection = 2.0. 2.0 >= 1.5 → switch.
    expect(joystickDirection(0.5, 2.0, 'E', cfg)).toBe('N')
  })
})
