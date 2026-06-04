/**
 * viewport 纯函数的契约测试。
 *
 * 这三个函数是移动端相机跟随的几何核心:玩家世界坐标、缩放、pan
 * clamp。逻辑独立、不依赖 React/DOM/Canvas,纯算术。
 */
import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { NEAR_VIEW_CELLS, playerWorldCenter, computeZoom, clampPan, MIN_ZOOM, MAX_ZOOM, clampZoom, zoomAroundPoint, recenterPan } from './viewport'

describe('playerWorldCenter', () => {
  it('把 (visualX, visualY) 折算到 layout 坐标系下的像素中心', () => {
    // visualX=2.5 是 cell 2 与 cell 3 的中点,中心 = (2.5+0.5) * 20 = 60
    expect(playerWorldCenter({ visualX: 2.5, visualY: 2.5 }, 20)).toEqual({ x: 60, y: 60 })
  })

  it('边界 visualX=0 对应第一个 cell 的中心,不是 (0, 0)', () => {
    expect(playerWorldCenter({ visualX: 0, visualY: 0 }, 20)).toEqual({ x: 10, y: 10 })
  })

  it('tween 中的分数 visualX 保留小数', () => {
    expect(playerWorldCenter({ visualX: 2.3, visualY: 1.7 }, 10)).toEqual({ x: 28, y: 22 })
  })
})

describe('computeZoom', () => {
  it('大迷宫 (cellSize 远小于 canvas/NEAR):zoom 远大于 1', () => {
    const zoom = computeZoom({ cellSize: 8 }, { width: 400, height: 800 }, NEAR_VIEW_CELLS)
    expect(zoom).toBeCloseTo(400 / (7 * 8))
    expect(zoom).toBeGreaterThan(1)
  })

  it('小迷宫 (cellSize 远大于 canvas/NEAR):zoom 小于 1,应走 desktop 路径', () => {
    const zoom = computeZoom({ cellSize: 80 }, { width: 400, height: 800 }, NEAR_VIEW_CELLS)
    expect(zoom).toBeLessThan(1)
  })

  it('临界:cellSize = canvas / NEAR 时 zoom 恰好为 1', () => {
    const zoom = computeZoom(
      { cellSize: 400 / 7 },
      { width: 400, height: 800 },
      NEAR_VIEW_CELLS,
    )
    expect(zoom).toBeCloseTo(1, 5)
  })

  it('取较窄边:canvas 高度远大于宽度时用宽度算', () => {
    const zoom = computeZoom({ cellSize: 10 }, { width: 200, height: 1000 }, NEAR_VIEW_CELLS)
    expect(zoom).toBeCloseTo(200 / 70)
  })
})

describe('MIN_ZOOM / MAX_ZOOM', () => {
  it('are 0.5 and 3', () => {
    expect(MIN_ZOOM).toBe(0.5)
    expect(MAX_ZOOM).toBe(3)
  })
})

describe('clampZoom', () => {
  it('returns the input when in range', () => {
    expect(clampZoom(1, MIN_ZOOM, MAX_ZOOM)).toBe(1)
    expect(clampZoom(1.5, MIN_ZOOM, MAX_ZOOM)).toBe(1.5)
  })
  it('clamps below the minimum', () => {
    expect(clampZoom(0.1, MIN_ZOOM, MAX_ZOOM)).toBe(MIN_ZOOM)
    expect(clampZoom(0, MIN_ZOOM, MAX_ZOOM)).toBe(MIN_ZOOM)
    expect(clampZoom(-5, MIN_ZOOM, MAX_ZOOM)).toBe(MIN_ZOOM)
  })
  it('clamps above the maximum', () => {
    expect(clampZoom(4, MIN_ZOOM, MAX_ZOOM)).toBe(MAX_ZOOM)
    expect(clampZoom(100, MIN_ZOOM, MAX_ZOOM)).toBe(MAX_ZOOM)
  })
  it('returns 1 when given NaN (defensive)', () => {
    expect(clampZoom(NaN, MIN_ZOOM, MAX_ZOOM)).toBe(1)
  })
  it('honors a custom range', () => {
    expect(clampZoom(0.5, 0.8, 1.2)).toBe(0.8)
    expect(clampZoom(1.5, 0.8, 1.2)).toBe(1.2)
  })
})

describe('clampPan (new: maze overlap only, no player-in-screen fallback)', () => {
  it('pan=0 inside the legal range is returned as-is', () => {
    // mazeW=200, zoom=1, areaW=400, playerWorld.x=100
    // range: [100 - 200 - 200, 100 + 200] = [-300, 300]; pan=0 fits
    const r = clampPan(
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      1,
      { width: 400, height: 400 },
      { width: 200, height: 200 },
    )
    expect(r).toEqual({ x: 0, y: 0 })
  })

  it('clamps to the right edge of the maze', () => {
    // mazeW=100, zoom=2, areaW=400, playerWorld.x=50
    // edgeMaxX = 50*2 + 200 = 300
    const r = clampPan(
      { x: 9999, y: 0 },
      { x: 50, y: 50 },
      2,
      { width: 400, height: 400 },
      { width: 100, height: 100 },
    )
    expect(r.x).toBe(300)
  })

  it('clamps to the left edge of the maze (player at x=0)', () => {
    // edgeMinX = 0*2 - 100*2 - 200 = -400
    const r = clampPan(
      { x: -9999, y: 0 },
      { x: 0, y: 50 },
      2,
      { width: 400, height: 400 },
      { width: 100, height: 100 },
    )
    expect(r.x).toBe(-400)
  })

  it('maze smaller than canvas: pan can extend past the old "player in screen" half-width', () => {
    // mazeW*zoom = 100*0.5 = 50 < canvasW = 400, so the maze fits fully in the screen.
    // New range: edgeMinX = 50*0.5 - 100*0.5 - 200 = -225
    //            edgeMaxX = 50*0.5 + 200 = 225
    // The old "player in screen" range was [-canvasW/2, canvasW/2] = [-200, 200].
    // pan=210 would have been clamped to 200 by the old constraint; the new
    // constraint only requires screen-maze overlap, so it passes through.
    const r = clampPan(
      { x: 210, y: 210 },
      { x: 50, y: 50 },
      0.5,
      { width: 400, height: 400 },
      { width: 100, height: 100 },
    )
    expect(r).toEqual({ x: 210, y: 210 })
  })

  it('player in a big maze corner: pan can be far past the old "player in screen" range', () => {
    // Big maze (mazeW=360, zoom≈4.45) with player at the corner (6, 6).
    // Old clampPan would constrain panX to ±187 (player-in-screen).
    // New constraint: edgeMinX = 6*4.452 - 360*4.452 - 187 = 26.7 - 1602.7 - 187 ≈ -1763
    //                 edgeMaxX = 6*4.452 + 187 ≈ 213.7
    // panX = -1500 should NOT be clamped (player is fine to leave the screen).
    const r = clampPan(
      { x: -1500, y: 0 },
      { x: 6, y: 6 },
      4.452,
      { width: 374, height: 772 },
      { width: 360, height: 360 },
    )
    expect(r.x).toBeCloseTo(-1500, 1)
    // sanity: not the old ±187 fallback
    expect(Math.abs(r.x)).toBeGreaterThan(187)
  })

  it('player in a big maze corner: positive drag accumulates smoothly', () => {
    let pan = { x: 0, y: 0 }
    for (let i = 0; i < 10; i++) {
      pan = clampPan(
        { x: pan.x + 15, y: pan.y + 10 },
        { x: 6, y: 6 },
        4.452,
        { width: 374, height: 772 },
        { width: 360, height: 360 },
      )
    }
    // accumulated input 150/100, well inside [edgeMin, edgeMax] from the case above
    expect(pan.x).toBeCloseTo(150, 1)
    expect(pan.y).toBeCloseTo(100, 1)
  })
})

describe('clampPan 属性', () => {
  it('output always lies in [pw.x*zoom - mazeW*zoom - canvasW/2, pw.x*zoom + canvasW/2]', () => {
    fc.assert(
      fc.property(
        fc.record({
          panX: fc.double({ min: -5000, max: 5000, noNaN: true }),
          panY: fc.double({ min: -5000, max: 5000, noNaN: true }),
          playerX: fc.double({ min: 0, max: 500, noNaN: true }),
          playerY: fc.double({ min: 0, max: 500, noNaN: true }),
          zoom: fc.double({ min: 0.5, max: 5, noNaN: true }),
          canvasW: fc.double({ min: 100, max: 1000, noNaN: true }),
          canvasH: fc.double({ min: 100, max: 1000, noNaN: true }),
          mazeW: fc.double({ min: 10, max: 1000, noNaN: true }),
          mazeH: fc.double({ min: 10, max: 1000, noNaN: true }),
        }),
        ({ panX, panY, playerX, playerY, zoom, canvasW, canvasH, mazeW, mazeH }) => {
          const px = Math.min(playerX, mazeW)
          const py = Math.min(playerY, mazeH)
          const result = clampPan(
            { x: panX, y: panY },
            { x: px, y: py },
            zoom,
            { width: canvasW, height: canvasH },
            { width: mazeW, height: mazeH },
          )
          const minX = px * zoom - mazeW * zoom - canvasW / 2
          const maxX = px * zoom + canvasW / 2
          const minY = py * zoom - mazeH * zoom - canvasH / 2
          const maxY = py * zoom + canvasH / 2
          expect(result.x).toBeGreaterThanOrEqual(minX)
          expect(result.x).toBeLessThanOrEqual(maxX)
          expect(result.y).toBeGreaterThanOrEqual(minY)
          expect(result.y).toBeLessThanOrEqual(maxY)
        },
      ),
    )
  })
})

describe('zoomAroundPoint', () => {
  it('anchor at canvas center, non-zero oldPan: pan shifts by oldPan * (1 - factor)', () => {
    const out = zoomAroundPoint(
      { pan: { x: 10, y: 20 }, zoom: 2 },
      { x: 200, y: 400 },
      1.5,
      { width: 400, height: 800 },
    )
    expect(out.pan).toEqual({ x: 15, y: 30 })
  })
  it('factor = 1 returns the input state (identity)', () => {
    const out = zoomAroundPoint(
      { pan: { x: 30, y: 40 }, zoom: 1.2 },
      { x: 50, y: 60 },
      1,
      { width: 400, height: 800 },
    )
    expect(out.pan).toEqual({ x: 30, y: 40 })
    expect(out.zoom).toBe(1.2)
  })
  it('zooming in around top-left anchor pulls pan positive (world sticks to corner)', () => {
    // anchor at (0,0); zoom 1 → 2: pan.x = 0 + (0 - 200 - 0) * (1 - 2) = 0 + 200 = 200
    const out = zoomAroundPoint(
      { pan: { x: 0, y: 0 }, zoom: 1 },
      { x: 0, y: 0 },
      2,
      { width: 400, height: 800 },
    )
    expect(out.pan.x).toBeCloseTo(200, 5)
    expect(out.pan.y).toBeCloseTo(400, 5)
  })
  it('zooming in around bottom-right anchor pulls pan negative', () => {
    // anchor at (W, H); zoom 1 → 2: pan.x = 0 + (W - W/2 - 0) * (1 - 2) = -W/2 = -200
    const out = zoomAroundPoint(
      { pan: { x: 0, y: 0 }, zoom: 1 },
      { x: 400, y: 800 },
      2,
      { width: 400, height: 800 },
    )
    expect(out.pan.x).toBeCloseTo(-200, 5)
    expect(out.pan.y).toBeCloseTo(-400, 5)
  })
  it('the world point under the anchor stays put across the zoom (regression)', () => {
    // Setup: zoom 1, pan 0, canvas 400x800. anchor (100, 200).
    //   world W.x = (anchor.x - canvas.x/2 - pan.x) / zoom = (100 - 200) / 1 = -100
    //   world W.y = (200 - 400) / 1 = -200
    // After zoomAroundPoint to factor 2, the same W.x should still project to anchor.x.
    const before = { pan: { x: 0, y: 0 }, zoom: 1 }
    const canvas = { width: 400, height: 800 }
    const anchor = { x: 100, y: 200 }
    const worldX = (anchor.x - canvas.width / 2 - before.pan.x) / before.zoom
    const worldY = (anchor.y - canvas.height / 2 - before.pan.y) / before.zoom
    const after = zoomAroundPoint(before, anchor, 2, canvas)
    const screenX = worldX * after.zoom + canvas.width / 2 + after.pan.x
    const screenY = worldY * after.zoom + canvas.height / 2 + after.pan.y
    expect(screenX).toBeCloseTo(anchor.x, 5)
    expect(screenY).toBeCloseTo(anchor.y, 5)
  })
})

describe('recenterPan', () => {
  it('always returns the origin', () => {
    expect(
      recenterPan({ x: 100, y: 100 }, 2, { width: 400, height: 800 }, { width: 500, height: 500 }),
    ).toEqual({ x: 0, y: 0 })
    expect(
      recenterPan({ x: 0, y: 0 }, 1, { width: 1, height: 1 }, { width: 1, height: 1 }),
    ).toEqual({ x: 0, y: 0 })
  })
  it('ignores all arguments except the call site', () => {
    // Two calls with totally different inputs must return the same value.
    const a = recenterPan({ x: 1, y: 2 }, 0.5, { width: 1, height: 1 }, { width: 1, height: 1 })
    const b = recenterPan({ x: 999, y: -999 }, 3, { width: 1000, height: 1000 }, { width: 9999, height: 9999 })
    expect(a).toEqual(b)
  })
})
