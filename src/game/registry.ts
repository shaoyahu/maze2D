/**
 * 把 `AlgoId` 联合类型映射到具体的生成器函数。这是 UI 用来查找
 * "生成算法 X 迷宫的那个函数" 的唯一真源 —— 新增算法只需在这里
 * 多加一行以及对应的实现文件。
 */
import type { AlgoId, Maze } from './types'
import type { Rng } from './rng'
import { generateDfs } from './generators/dfs'
import { generatePrim } from './generators/prim'
import { generateKruskal } from './generators/kruskal'
import { generateWilson } from './generators/wilson'

export type Generator = (width: number, height: number, seed: number, rng: Rng) => Maze

export const GENERATORS: Readonly<Record<AlgoId, Generator>> = {
  dfs: generateDfs,
  prim: generatePrim,
  kruskal: generateKruskal,
  wilson: generateWilson,
}

export const ALGO_LABELS: Readonly<Record<AlgoId, string>> = {
  dfs: '递归回溯',
  prim: '随机 Prim',
  kruskal: 'Kruskal',
  wilson: 'Wilson',
}
