/**
 * HUD 切换按钮 → store.moveMode → MovePad 重新挂载 → InputSource
 * 切换的端到端集成测试。
 *
 * 这条链路跨越三个模块:
 *   1. `Hud` 组件(渲染 .hud-move-mode 按钮,点击后调 setMoveMode)
 *   2. `useSettings` Zustand store(被 setMoveMode 翻 moveMode)
 *   3. `MovePad` 组件(订阅 store 后,新 mode 触发 useEffect 重建 InputSource)
 *
 * 重点:
 *   - 验证 store 翻转后 MovePad 渲染输出真的换了(knob ↔ 4 keys)
 *   - 验证 MovePadHandle.input 仍然 non-null(切换后新 input 就位)
 *   - 验证旧 input 被 destroy(`useEffect` cleanup 跑过)
 *
 * 用一个 wrapper 组件订阅 `moveMode` 当 prop 喂给 MovePad —— 这模拟
 * 了 App.tsx 的接线 (`<MovePad ref={movePadRef} mode={moveMode} />`)。
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { createRef } from 'react'
import { render, fireEvent, act, waitFor } from '@testing-library/react'
import { Hud } from './Hud'
import { MovePad, type MovePadHandle } from './MovePad'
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

interface WrapperProps {
  movePadRef: React.RefObject<MovePadHandle | null>
}

// 模拟 App.tsx 接线:从 store 读 moveMode,作为 prop 传给 MovePad。
// 这样 store 一变,MovePad 就跟着重渲染(由 useEffect [mode] 重建
// InputSource),完整复现真实集成路径。
function Wrapper({ movePadRef }: WrapperProps): React.JSX.Element {
  const mode = useSettings((s) => s.moveMode)
  return <MovePad ref={movePadRef} mode={mode} />
}

describe('HUD 移动方式切换 → MovePad 联动', () => {
  beforeEach(resetSettings)
  afterEach(resetSettings)

  it('点击切换按钮后,store.moveMode 翻转 + MovePad DOM 从 knob 变 4 键 + input 重建', () => {
    const movePadRef = createRef<MovePadHandle>()
    const { container } = render(
      <>
        <Hud
          onNewMaze={vi.fn()}
          onReset={vi.fn()}
          moves={0}
          onZoomIn={vi.fn()}
          onZoomOut={vi.fn()}
          onRecenter={vi.fn()}
          viewportMode="mobile"
        />
        <Wrapper movePadRef={movePadRef} />
      </>,
    )

    // 初始:joystick 模式,渲染 .move-pad-knob,无 [data-dir] 按钮
    expect(useSettings.getState().moveMode).toBe('joystick')
    expect(container.querySelector('.move-pad-knob')).not.toBeNull()
    expect(container.querySelectorAll('.move-pad-key').length).toBe(0)
    const oldInput = movePadRef.current?.input
    expect(oldInput).not.toBeNull()

    // spy 旧 input.destroy() 验证 useEffect cleanup 跑过
    const destroySpy = vi.spyOn(oldInput!, 'destroy')

    // 点击 HUD 上的切换按钮 (act() 包一下,让 store 订阅触发的
    // 子组件重渲染也被 React 视为在测试同步阶段内)
    const toggleBtn = container.querySelector<HTMLButtonElement>('.hud-move-mode')!
    act(() => {
      fireEvent.click(toggleBtn)
    })

    // store 已翻到 keys
    expect(useSettings.getState().moveMode).toBe('keys')

    // MovePad 重渲染:knob 消失,4 键出现
    expect(container.querySelector('.move-pad-knob')).toBeNull()
    expect(container.querySelectorAll('.move-pad-key').length).toBe(4)

    // 旧 input 被 destroy,新 input 就位(且 ref 同步刷)
    expect(destroySpy).toHaveBeenCalled()
    const newInput = movePadRef.current?.input
    expect(newInput).not.toBeNull()
    expect(newInput).not.toBe(oldInput)

    // 再点一次,回到 joystick
    act(() => {
      fireEvent.click(toggleBtn)
    })
    expect(useSettings.getState().moveMode).toBe('joystick')
    expect(container.querySelector('.move-pad-knob')).not.toBeNull()
    expect(container.querySelectorAll('.move-pad-key').length).toBe(0)
  })

  it('新 input 可读 — 模拟 4 键模式 N 键按下后 read()=N', async () => {
    const movePadRef = createRef<MovePadHandle>()
    const { container } = render(
      <>
        <Hud
          onNewMaze={vi.fn()}
          onReset={vi.fn()}
          moves={0}
          onZoomIn={vi.fn()}
          onZoomOut={vi.fn()}
          onRecenter={vi.fn()}
          viewportMode="mobile"
        />
        <Wrapper movePadRef={movePadRef} />
      </>,
    )

    // 直接设 store,跳过 click 链路(由第一个测试覆盖)。这样既验
    // 证 store→MovePad 联动,又避免与 click 触发器的事件循环
    // 同步性争 act() 的覆盖范围。
    await act(async () => {
      useSettings.getState().setMoveMode('keys')
    })
    await waitFor(() => {
      expect(container.querySelectorAll('.move-pad-key').length).toBe(4)
    })

    // 模拟 pointerdown N 键 (jsdom 没有 PointerEvent,沿用 MovePad.test 的 helper 思路)
    const btnN = container.querySelector<HTMLButtonElement>('.move-pad-key--n')!
    act(() => {
      const e = new MouseEvent('pointerdown', { bubbles: true, cancelable: true })
      Object.defineProperty(e, 'pointerId', { value: 1, configurable: true })
      btnN.dispatchEvent(e)
    })

    expect(movePadRef.current?.input?.read()).toBe('N')
  })
})
