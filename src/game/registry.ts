/**
 * Maps the `AlgoId` union to a concrete generator function. This is
 * the single source of truth the UI uses to look up "the function
 * that makes a maze of algorithm X" — adding a new algorithm means
 * one entry here plus the implementation file.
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
  dfs: 'Recursive Backtracker',
  prim: "Prim's",
  kruskal: "Kruskal's",
  wilson: "Wilson's",
}
