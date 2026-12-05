import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../state/defaults'
import { backdropIds, backdropLook, parallax, slotFor } from './backdrop'

describe('backdrops', () => {
  const b = { same: false, all: { id: 'a', clarity: 0.1 }, pond: { id: 'p', clarity: 0.5 }, spatial: { id: null, clarity: 0.9 } }
  it('gives each view its own photo, or the shared one', () => {
    expect(slotFor(b, 'pond').id).toBe('p')
    expect(slotFor(b, 'spatial').id).toBeNull()
    expect(slotFor({ ...b, same: true }, 'spatial').id).toBe('a')
  })
  it('lists each picture once', () => {
    expect(backdropIds(b).sort()).toEqual(['a', 'p'])
    expect(backdropIds({ ...b, pond: { id: 'a', clarity: 1 } })).toEqual(['a'])
  })
  it('starts with no photo anywhere, one shared', () => {
    expect(DEFAULT_SETTINGS.backdrops.same).toBe(true)
    expect(backdropIds(DEFAULT_SETTINGS.backdrops)).toEqual([])
  })
  it('is hazier and more veiled at one end, clearer at the other, and never leaves the range', () => {
    const hazy = backdropLook(0)
    const clear = backdropLook(1)
    expect(hazy.blur).toBeGreaterThan(clear.blur)
    expect(hazy.veil).toBeGreaterThan(clear.veil)
    expect(clear.veil).toBeGreaterThan(0.3) // (always tinted)
    expect(backdropLook(-5)).toEqual(hazy)
    expect(backdropLook(9)).toEqual(clear)
  })
  it('drifts slowly and never past its limit', () => {
    const t = (tx: number) => Number(parallax(tx, 0, 1, 1000, 800).match(/translate\(([-\d.]+)px/)![1])
    expect(t(0)).toBe(0)
    expect(t(100)).toBeGreaterThan(0)
    expect(t(100)).toBeLessThan(10) // far slower than the view
    expect(Math.abs(t(1e6))).toBeLessThanOrEqual(1000 * 0.08)
    expect(t(-300)).toBeLessThan(0)
  })
})
