import { describe, expect, it } from 'vitest'
import { fitsIn, hasSize, isSize, sizeOf } from './size'
import { normalizeTask } from './normalize'

describe('task size', () => {
  it('counts an unsaid size as small, but shows nothing for it', () => {
    expect(sizeOf({})).toBe('small')
    expect(sizeOf({ size: null })).toBe('small')
    expect(hasSize({})).toBe(false)
    expect(hasSize({ size: 'big' })).toBe(true)
  })
  it('knows the four sizes and nothing else', () => {
    expect(['quick', 'small', 'medium', 'big'].every(isSize)).toBe(true)
    expect(isSize('huge')).toBe(false)
  })
  it('fits what is free: a big one never fits, a quick one nearly always does', () => {
    expect(fitsIn({ size: 'quick' }, 10)).toBe(true)
    expect(fitsIn({ size: 'small' }, 20)).toBe(false)
    expect(fitsIn({ size: 'medium' }, 600)).toBe(true)
    expect(fitsIn({ size: 'big' }, 100000)).toBe(false)
  })
  it('keeps a size from another device, and drops one this build does not know', () => {
    expect(normalizeTask({ id: 'a', size: 'medium' }).size).toBe('medium')
    expect(normalizeTask({ id: 'b', size: 'gigantic' }).size).toBeNull()
    expect(normalizeTask({ id: 'c' }).size).toBeUndefined()
  })
})
