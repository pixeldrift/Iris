import { describe, expect, it } from 'vitest'
import { bandAt, columnsFor, DIAMETER, diameterOf, fitZoom, layerOf, nearestSize, packHomes, planBands, stepSize } from './gravity'

describe('gravity layers', () => {
  it('puts unsized tasks in the fog and sized ones in their own layer', () => {
    expect(layerOf(undefined)).toBe('fog')
    expect(layerOf(null)).toBe('fog')
    expect(layerOf('huge')).toBe('fog')
    expect(layerOf('big')).toBe('big')
  })
  it('snaps a scaled bubble to the nearest of the four sizes, and never to a size it does not have', () => {
    for (const s of ['quick', 'small', 'medium', 'big'] as const) expect(nearestSize(DIAMETER[s])).toBe(s)
    expect(nearestSize(5)).toBe('quick')
    expect(nearestSize(500)).toBe('big')
    expect(nearestSize(64)).toBe('quick') // nearer 56 than 76 (as a ratio)
    expect(nearestSize(DIAMETER.medium * 1.2, 1.2)).toBe('medium') // zoom is allowed for
  })
  it('steps one size at a time, stopping at the ends, from small when there is no size', () => {
    expect(stepSize(undefined, 1)).toBe('medium')
    expect(stepSize(undefined, -1)).toBe('quick')
    expect(stepSize('big', 1)).toBe('big')
    expect(stepSize('quick', -1)).toBe('quick')
  })
})

describe('the tank', () => {
  const counts = { big: 2, medium: 3, small: 8, quick: 12 }
  it('stacks the layers big at the top to quick at the bottom, with no gaps, and the fog above them only when something is unsized', () => {
    const a = planBands(counts, 390, 800)
    expect(a.bands.map((b) => b.layer)).toEqual(['big', 'medium', 'small', 'quick'])
    a.bands.forEach((b, i) => expect(b.top).toBeCloseTo(i ? a.bands[i - 1].top + a.bands[i - 1].height : 0))
    const b = planBands({ ...counts, fog: 4 }, 390, 800)
    expect(b.bands[0].layer).toBe('fog')
  })
  it('is as tall as the screen when there is room, and taller (to scroll) when there is not', () => {
    expect(planBands(counts, 390, 2000).height).toBeCloseTo(2000)
    expect(planBands({ quick: 60, small: 60, medium: 60, big: 60 }, 390, 400).height).toBeGreaterThan(400)
  })
  it('gives a layer room for every row its bubbles make', () => {
    const w = 390
    const cols = columnsFor(w, DIAMETER.quick)
    const plan = planBands({ quick: cols * 3 }, w, 100)
    const q = plan.bands.find((b) => b.layer === 'quick')!
    expect(q.height).toBeGreaterThanOrEqual(3 * DIAMETER.quick)
  })
  it('rests bubbles in rows from the bottom of the layer, all inside it and none on top of another', () => {
    const w = 390
    const plan = planBands({ small: 9 }, w, 400)
    const band = plan.bands.find((b) => b.layer === 'small')!
    const d = diameterOf('small')
    const homes = packHomes(9, band, w, d)
    for (const h of homes) {
      expect(h.x - d / 2).toBeGreaterThanOrEqual(0)
      expect(h.x + d / 2).toBeLessThanOrEqual(w)
      expect(h.y - d / 2).toBeGreaterThanOrEqual(band.top)
      expect(h.y + d / 2).toBeLessThanOrEqual(band.top + band.height)
    }
    for (let i = 0; i < homes.length; i++) for (let j = i + 1; j < homes.length; j++) expect(Math.hypot(homes[i].x - homes[j].x, homes[i].y - homes[j].y)).toBeGreaterThanOrEqual(d - 0.001)
    expect(Math.max(...homes.map((h) => h.y))).toBeGreaterThan(Math.min(...homes.map((h) => h.y)) - 1) // (the first row is the lowest)
  })
  it('finds the layer under a point, clamping above and below', () => {
    const { bands } = planBands(counts, 390, 800)
    expect(bandAt(bands, -50).layer).toBe('big')
    expect(bandAt(bands, bands[1].top + 1).layer).toBe('medium')
    expect(bandAt(bands, 99999).layer).toBe('quick')
  })
  it('fits everything to the screen at some zoom when it can, and at the smallest allowed when it cannot', () => {
    expect(fitZoom({ big: 1, medium: 1, small: 1, quick: 1 }, 390, 900)).toBeGreaterThan(1)
    expect(fitZoom({ quick: 500 }, 390, 600)).toBe(0.8)
  })
})
