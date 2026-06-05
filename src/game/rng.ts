/**
 * 可种子的 PRNG 和数组辅助函数。
 *
 * 内核完全确定：每个生成器都接受一个 `Rng`（而不是直接 `Math.random`），
 * 因此同一颗种子下两个迷宫在位级别完全相同。这让属性测试得以断言
 * "可复现性"，也让玩家能重玩同一关。
 *
 * 实现：`mulberry32` —— 一个 32 位状态的微型 PRNG，统计质量足以用于
 * 游戏。**不**是密码学安全的。
 */
export type Rng = () => number

/**
 * 用整数种子构造一个全新的 RNG 闭包。返回的函数产出 `[0, 1)` 区间
 * 内的数。
 */
export function createRng(seed: number): Rng {
  let a = seed >>> 0
  return function next(): number {
    a = (a + 0x6d2b79f5) | 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** `[0, max)` 区间内的均匀整数。若 `max <= 0` 则抛出。 */
export function randInt(rng: Rng, max: number): number {
  if (!Number.isFinite(max) || max <= 0) {
    throw new RangeError(`randInt: max 必须 > 0，得到 ${max}`)
  }
  return Math.floor(rng() * max)
}

/** Fisher–Yates 洗牌。返回新数组，输入保持不变。 */
export function shuffle<T>(rng: Rng, arr: readonly T[]): T[] {
  const out = arr.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1)
    const tmp = out[i] as T
    out[i] = out[j] as T
    out[j] = tmp
  }
  return out
}

/** 均匀选取一个元素。对空数组抛出。 */
export function pick<T>(rng: Rng, arr: readonly T[]): T {
  if (arr.length === 0) {
    throw new RangeError('pick: 不能从空数组中选取')
  }
  return arr[randInt(rng, arr.length)] as T
}
