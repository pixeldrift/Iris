import { describe, expect, it } from 'vitest'
import { fitPriorityScale } from './priorityFit'

describe('fitting the Eisenhower bubbles to the grid', () => {
  it('keeps full size when there is room, shrinks when crowded, and never goes below the floor', () => {
    expect(fitPriorityScale([], 600, 600)).toBe(1)
    expect(fitPriorityScale([{ fx: 0.2, fy: 0.2, weight: 0.5 }, { fx: 0.8, fy: 0.8, weight: 0.5 }], 900, 700)).toBe(1)
    const crowded = Array.from({ length: 30 }, (_, i) => ({ fx: 0.4 + (i % 5) * 0.03, fy: 0.4 + Math.floor(i / 5) * 0.03, weight: 0.8 }))
    const s = fitPriorityScale(crowded, 600, 600)
    expect(s).toBeLessThan(0.7)
    expect(s).toBeGreaterThanOrEqual(0.3)
  })
  it('shrinks for a small grid even with few items', () => {
    expect(fitPriorityScale([{ fx: 0.5, fy: 0.5, weight: 1 }], 200, 200)).toBeLessThan(1)
  })
})
