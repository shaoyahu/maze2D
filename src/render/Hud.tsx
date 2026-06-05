/**
 * 屏幕顶部的 HUD：关卡选择、算法选择、尺寸选择、步数计数、
 * "Reset" / "New maze" 按钮，以及主题切换。
 *
 * HUD 只是 `useSettings` + 给它的 props（`onNewMaze`、`onReset`、
 * `moves`）的一个视图。它自己不持有任何状态 —— 设置 store 是
 * 算法 / 主题 / gridSize / 关卡的唯一真相源。
 *
 * 算法 + 尺寸只在 `procedural` 模式里有意义，所以其他关卡下会
 * 自动隐去 —— 避免在手工设计或无尽模式下让工具栏过于嘈杂。
 */
import { useSettings, GRID_SIZES } from '../app/store/settingsStore'
import { ALGO_LABELS, GENERATORS } from '@game/registry'
import { LEVELS } from '@game/levels'
import type { AlgoId } from '@game/types'
import type { LevelId } from '@game/levels'
import type { GridSizeId, Theme, MoveMode } from '../app/store/settings'
import type { ViewportMode } from '../app/hooks/useViewportMode'
import './Hud.css'

export interface HudProps {
  /** 用新随机种子重新生成迷宫（算法 / 尺寸不变）。 */
  onNewMaze: () => void
  /** 把玩家重置到当前迷宫的起点。 */
  onReset: () => void
  /** 来自 game store 的实时步数。 */
  moves: number
  /** HUD 放大按钮:userZoom *= 1.25。 */
  onZoomIn: () => void
  /** HUD 缩小按钮:userZoom /= 1.25。 */
  onZoomOut: () => void
  /** HUD 回中按钮:pan → 0,zoom → 1。 */
  onRecenter: () => void
  /** 当前视口模式:仅在 mobile 时显示移动方式切换按钮。 */
  viewportMode: ViewportMode
}

const MOVE_ICON: Readonly<Record<MoveMode, string>> = {
  joystick: '🎮',
  keys: '⌨',
}
const MOVE_LABEL: Readonly<Record<MoveMode, string>> = {
  joystick: '移动方式:摇杆(点击切换为方向键)',
  keys: '移动方式:方向键(点击切换为摇杆)',
}

const THEME_ICON: Readonly<Record<Theme, string>> = {
  auto: '◐',
  light: '☀',
  dark: '☾',
}

const THEME_LABEL: Readonly<Record<Theme, string>> = {
  auto: '主题：跟随系统',
  light: '主题：浅色',
  dark: '主题：深色',
}

/**
 * 计算"点一下"应该去到的下一档主题。
 *
 * 规则:始终切到**视觉上**相反的那档,这样每次点击都一定有可见
 * 变化。如果当前是 `auto`,就读一下系统现在显示的是浅还是深,
 * 然后跳到反面;之后就在 `light ↔ dark` 之间翻转。
 *
 * 之所以不再把 `auto` 放进循环里:`auto` 和 `light`(或 `auto` 和
 * `dark`)在系统偏好已经匹配时视觉上完全一样,会出现"点了一下
 * 却看不到变化"的迷惑体验。
 */
function nextTheme(current: Theme): Theme {
  if (current === 'dark') return 'light'
  if (current === 'light') return 'dark'
  // current === 'auto':按系统当前显示的反面跳
  const systemDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  return systemDark ? 'light' : 'dark'
}

export function Hud({ onNewMaze, onReset, moves, onZoomIn, onZoomOut, onRecenter, viewportMode }: HudProps) {
  const algorithm = useSettings((s) => s.algorithm)
  const theme = useSettings((s) => s.theme)
  const gridSize = useSettings((s) => s.gridSize)
  const level = useSettings((s) => s.level)
  const setAlgorithm = useSettings((s) => s.setAlgorithm)
  const setTheme = useSettings((s) => s.setTheme)
  const setGridSize = useSettings((s) => s.setGridSize)
  const setLevel = useSettings((s) => s.setLevel)
  const moveMode = useSettings((s) => s.moveMode)
  const setMoveMode = useSettings((s) => s.setMoveMode)

  const showProceduralControls = level === 'procedural'

  return (
    <div className="hud" role="toolbar" aria-label="迷宫控制">
      <div className="hud-group">
        <label className="hud-field">
          <span className="hud-field-label">关卡</span>
          <select
            className="hud-select"
            value={level}
            onChange={(e) => setLevel(e.target.value as LevelId)}
            aria-label="关卡"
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
              <span className="hud-field-label">算法</span>
              <select
                className="hud-select"
                value={algorithm}
                onChange={(e) => setAlgorithm(e.target.value as AlgoId)}
                aria-label="生成算法"
              >
                {(Object.keys(GENERATORS) as AlgoId[]).map((id) => (
                  <option key={id} value={id}>
                    {ALGO_LABELS[id]}
                  </option>
                ))}
              </select>
            </label>
            <label className="hud-field">
              <span className="hud-field-label">尺寸</span>
              <select
                className="hud-select"
                value={gridSize}
                onChange={(e) => setGridSize(e.target.value as GridSizeId)}
                aria-label="网格尺寸"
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
          {moves} 步
        </span>
        <div className="hud-zoom" role="group" aria-label="视口">
          <button className="hud-btn" onClick={onZoomOut} type="button" aria-label="缩小">−</button>
          <button className="hud-btn" onClick={onRecenter} type="button" aria-label="回中">◎</button>
          <button className="hud-btn" onClick={onZoomIn} type="button" aria-label="放大">＋</button>
        </div>
        <button className="hud-btn" onClick={onReset} type="button">
          重新开始
        </button>
        <button className="hud-btn" onClick={onNewMaze} type="button">
          新迷宫
        </button>
        {viewportMode === 'mobile' && (
          <button
            className="hud-btn hud-move-mode"
            onClick={() => setMoveMode(moveMode === 'joystick' ? 'keys' : 'joystick')}
            type="button"
            aria-label={MOVE_LABEL[moveMode]}
            title={MOVE_LABEL[moveMode]}
          >
            <span aria-hidden="true">{MOVE_ICON[moveMode]}</span>
          </button>
        )}
        <button
          className="hud-btn hud-theme"
          onClick={() => setTheme(nextTheme(theme))}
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
