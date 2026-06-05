import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, fireEvent } from '@testing-library/react'
import { Hud } from './Hud'
import { useSettings } from '../app/store/settingsStore'

// 复位 store 到默认值,避免 setMoveMode 污染后续测试。
function resetSettings(): void {
  useSettings.setState({
    algorithm: 'dfs',
    theme: 'auto',
    gridSize: 'medium',
    level: 'procedural',
    moveMode: 'joystick',
  })
}

describe('Hud 移动方式切换按钮', () => {
  beforeEach(() => resetSettings())
  afterEach(() => resetSettings())

  it('viewportMode=mobile 时渲染 .hud-move-mode 按钮', () => {
    const { container } = render(
      <Hud
        onNewMaze={vi.fn()}
        onReset={vi.fn()}
        moves={0}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onRecenter={vi.fn()}
        viewportMode="mobile"
      />,
    )
    expect(container.querySelector('.hud-move-mode')).not.toBeNull()
  })

  it('viewportMode=desktop 时不渲染 .hud-move-mode 按钮', () => {
    const { container } = render(
      <Hud
        onNewMaze={vi.fn()}
        onReset={vi.fn()}
        moves={0}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onRecenter={vi.fn()}
        viewportMode="desktop"
      />,
    )
    expect(container.querySelector('.hud-move-mode')).toBeNull()
  })

  it('点击切换按钮后 store 的 moveMode 翻转', () => {
    const { container } = render(
      <Hud
        onNewMaze={vi.fn()}
        onReset={vi.fn()}
        moves={0}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onRecenter={vi.fn()}
        viewportMode="mobile"
      />,
    )
    expect(useSettings.getState().moveMode).toBe('joystick')
    const btn = container.querySelector<HTMLButtonElement>('.hud-move-mode')!
    fireEvent.click(btn)
    expect(useSettings.getState().moveMode).toBe('keys')
    fireEvent.click(btn)
    expect(useSettings.getState().moveMode).toBe('joystick')
  })

  it('按钮 aria-label 反映当前模式', () => {
    const { container } = render(
      <Hud
        onNewMaze={vi.fn()}
        onReset={vi.fn()}
        moves={0}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onRecenter={vi.fn()}
        viewportMode="mobile"
      />,
    )
    const btn = container.querySelector<HTMLButtonElement>('.hud-move-mode')!
    expect(btn.getAttribute('aria-label')).toContain('摇杆')
  })
})
