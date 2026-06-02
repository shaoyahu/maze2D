/**
 * Seedable PRNG and array helpers.
 *
 * The kernel is fully deterministic: every generator takes an `Rng`
 * (not a `Math.random` call) so two mazes built with the same seed
 * are bit-identical. This is what lets the property tests assert
 * "reproducibility" and what lets the player replay a level.
 *
 * Implementation: `mulberry32` — a tiny 32-bit-state PRNG with good
 * statistical quality for game use. Not cryptographic.
 */
export type Rng = () => number

/**
 * Build a fresh RNG closure from an integer seed. The returned
 * function yields numbers in [0, 1).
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

/** Uniform integer in `[0, max)`. Throws if `max <= 0`. */
export function randInt(rng: Rng, max: number): number {
  if (!Number.isFinite(max) || max <= 0) {
    throw new RangeError(`randInt: max must be > 0, got ${max}`)
  }
  return Math.floor(rng() * max)
}

/** Fisher–Yates shuffle. Returns a new array; the input is untouched. */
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

/** Pick a uniform random element. Throws on empty input. */
export function pick<T>(rng: Rng, arr: readonly T[]): T {
  if (arr.length === 0) {
    throw new RangeError('pick: cannot pick from empty array')
  }
  return arr[randInt(rng, arr.length)] as T
}
