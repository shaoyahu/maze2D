/**
 * The top-of-screen HUD: level picker, algorithm picker, size
 * picker, move counter, "Reset" / "New maze" buttons, and a
 * theme toggle.
 *
 * The HUD is purely a view over `useSettings` + the props it's
 * given (`onNewMaze`, `onReset`, `moves`). It does not own any
 * state of its own — the settings store is the single source of
 * truth for algorithm/theme/gridSize/level.
 *
 * Algorithm + size are only meaningful in `procedural` mode, so
 * they collapse out for any other level — keeps the toolbar from
 * getting noisy on a hand-designed or endless run.
 */
import { useSettings, GRID_SIZES } from '../app/store/settingsStore'
import { ALGO_LABELS, GENERATORS } from '../game/registry'
import { LEVELS } from '../game/levels'
import type { AlgoId } from '../game/types'
import type { LevelId } from '../game/levels'
import type { GridSizeId, Theme } from '../app/store/settings'
import './Hud.css'

export interface HudProps {
  /** Regenerate a maze with a new random seed (same algorithm/size). */
  onNewMaze: () => void
  /** Reset the player to the start of the current maze. */
  onReset: () => void
  /** Live move count from the game store. */
  moves: number
}

const THEME_NEXT: Readonly<Record<Theme, Theme>> = {
  auto: 'light',
  light: 'dark',
  dark: 'auto',
}

const THEME_ICON: Readonly<Record<Theme, string>> = {
  auto: '◐',
  light: '☀',
  dark: '☾',
}

const THEME_LABEL: Readonly<Record<Theme, string>> = {
  auto: 'Theme: auto (follow system)',
  light: 'Theme: light',
  dark: 'Theme: dark',
}

export function Hud({ onNewMaze, onReset, moves }: HudProps) {
  const algorithm = useSettings((s) => s.algorithm)
  const theme = useSettings((s) => s.theme)
  const gridSize = useSettings((s) => s.gridSize)
  const level = useSettings((s) => s.level)
  const setAlgorithm = useSettings((s) => s.setAlgorithm)
  const setTheme = useSettings((s) => s.setTheme)
  const setGridSize = useSettings((s) => s.setGridSize)
  const setLevel = useSettings((s) => s.setLevel)

  const showProceduralControls = level === 'procedural'

  return (
    <div className="hud" role="toolbar" aria-label="Maze controls">
      <div className="hud-group">
        <label className="hud-field">
          <span className="hud-field-label">Level</span>
          <select
            className="hud-select"
            value={level}
            onChange={(e) => setLevel(e.target.value as LevelId)}
            aria-label="Level"
          >
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        {showProceduralControls && (
          <>
            <label className="hud-field">
              <span className="hud-field-label">Algorithm</span>
              <select
                className="hud-select"
                value={algorithm}
                onChange={(e) => setAlgorithm(e.target.value as AlgoId)}
                aria-label="Generation algorithm"
              >
                {(Object.keys(GENERATORS) as AlgoId[]).map((id) => (
                  <option key={id} value={id}>
                    {ALGO_LABELS[id]}
                  </option>
                ))}
              </select>
            </label>
            <label className="hud-field">
              <span className="hud-field-label">Size</span>
              <select
                className="hud-select"
                value={gridSize}
                onChange={(e) => setGridSize(e.target.value as GridSizeId)}
                aria-label="Grid size"
              >
                {(Object.keys(GRID_SIZES) as GridSizeId[]).map((g) => (
                  <option key={g} value={g}>
                    {`${GRID_SIZES[g]} × ${GRID_SIZES[g]}`}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      <div className="hud-group hud-group-end">
        <span className="hud-moves" aria-live="polite">
          {moves} move{moves === 1 ? '' : 's'}
        </span>
        <button className="hud-btn" onClick={onReset} type="button">
          Reset
        </button>
        <button className="hud-btn" onClick={onNewMaze} type="button">
          New maze
        </button>
        <button
          className="hud-btn hud-theme"
          onClick={() => setTheme(THEME_NEXT[theme])}
          type="button"
          aria-label={THEME_LABEL[theme]}
          title={THEME_LABEL[theme]}
        >
          <span aria-hidden="true">{THEME_ICON[theme]}</span>
        </button>
      </div>
    </div>
  )
}
