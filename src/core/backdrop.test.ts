import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../state/defaults'
import { backdropIds, backdropLook, backdropWire, normalizeBackdrops, orphans, parallax, slotFor, withClarity, withoutPhoto, withPhoto, withShared } from './backdrop'

describe('backdrops', () => {
  const b = { same: false, all: { id: 'a', clarity: 0.1 }, pond: { id: 'p', clarity: 0.5 }, spatial: { id: null, clarity: 0.9 } }
  it('gives each view its own photo, or the shared one', () => {
    expect(slotFor(b, 'pond').id).toBe('p')
    expect(slotFor(b, 'spatial').id).toBeNull()
    expect(slotFor({ ...b, same: true }, 'spatial').id).toBe('a')
  })
  it('lists each picture once', () => {
    expect(backdropIds(b)).toEqual(['p']) // (a photo each: the shared slot is not in use)
    expect(backdropIds({ ...b, same: true })).toEqual(['a'])
    expect(backdropIds({ ...b, spatial: { id: 'p', clarity: 1 } })).toEqual(['p'])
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

describe('changing backdrops', () => {
  const none = DEFAULT_SETTINGS.backdrops
  it('puts a photo in the shared slot while one is used for all, else in the view\'s own', () => {
    expect(withPhoto(none, 'pond', 'x1').all.id).toBe('x1')
    const each = { ...none, same: false }
    expect(withPhoto(each, 'pond', 'x1').pond.id).toBe('x1')
    expect(withPhoto(each, 'pond', 'x1').spatial.id).toBeNull()
    expect(withClarity(each, 'spatial', 0.8).spatial.clarity).toBe(0.8)
  })
  it('takes the photo away, from every view while it is shared', () => {
    const shared = withPhoto(none, 'pond', 'x1')
    expect(slotFor(withoutPhoto(shared, 'spatial'), 'pond').id).toBeNull()
    const each = withShared(shared, 'pond', false)
    const gone = withoutPhoto(each, 'pond')
    expect(slotFor(gone, 'pond').id).toBeNull()
    expect(slotFor(gone, 'spatial').id).toBe('x1')
  })
  it('turning "use for all" off gives each view the shared photo; turning it on takes the one being looked at', () => {
    const each = withShared(withPhoto(none, 'pond', 'x1'), 'pond', false)
    expect([each.pond.id, each.spatial.id]).toEqual(['x1', 'x1'])
    const split = { ...each, spatial: { id: 'y2', clarity: 0.9 } }
    const again = withShared(split, 'spatial', true)
    expect(again.all).toEqual({ id: 'y2', clarity: 0.9 })
    expect(withShared(again, 'pond', true)).toBe(again)
    // a view without a photo turning it on leaves the shared one
    expect(withShared({ ...split, spatial: { id: null, clarity: 0.5 } }, 'spatial', true).all.id).toBe('x1') // (the other view's)
    expect(withShared(none, 'spatial', false).all.id).toBeNull()
  })
  it('names the pictures no longer used, but not one that is still used somewhere', () => {
    const each = withShared(withPhoto(none, 'pond', 'x1'), 'pond', false)
    expect(orphans(each, withoutPhoto(each, 'pond'))).toEqual([]) // (still the spatial view's)
    expect(orphans(withoutPhoto(each, 'pond'), withoutPhoto(withoutPhoto(each, 'pond'), 'spatial'))).toEqual(['x1'])
    expect(orphans(withPhoto(none, 'pond', 'x1'), withPhoto(none, 'pond', 'x2'))).toEqual(['x1'])
  })
})

describe('the choice travelling between devices', () => {
  const none = DEFAULT_SETTINGS.backdrops
  it('round-trips through its wire shape', () => {
    const b = { same: false, all: { id: null, clarity: 0.35 }, pond: { id: 'p1', clarity: 0.6 }, spatial: { id: 's1', clarity: 0.2 } }
    expect(normalizeBackdrops(backdropWire(b), none)).toEqual(b)
  })
  it('makes anything odd from outside safe', () => {
    const odd = normalizeBackdrops({ same: 'no', all: { id: '../../etc', clarity: 9 }, pond: { id: 5, clarity: 'x' }, spatial: null }, none)
    expect(odd.all).toEqual({ id: null, clarity: 1 })
    expect(odd.pond).toEqual({ id: null, clarity: none.pond.clarity })
    expect(odd.spatial).toEqual(none.spatial)
    expect(odd.same).toBe(true)
  })
})
