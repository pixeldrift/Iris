import { describe, expect, it } from 'vitest'
import { nextTip, tipDue, TIPS, TOUR } from './content'

describe('the tour and the tips', () => {
  it('has distinct ids, and each step that points at something says what', () => {
    expect(new Set(TOUR.map((s) => s.id)).size).toBe(TOUR.length)
    expect(new Set(TIPS.map((t) => t.id)).size).toBe(TIPS.length)
    for (const s of TOUR) expect(s.body({ filtered: false }).length).toBeGreaterThan(20)
  })
  it('says plainly that tagging a person shares nothing', () => {
    const people = TOUR.find((s) => s.id === 'people')!.body({ filtered: false })
    expect(people).toMatch(/nothing is shared/i)
  })
  it('goes through the tips in order, skipping the ones seen, and ends', () => {
    expect(nextTip([])?.id).toBe(TIPS[0].id)
    expect(nextTip([TIPS[0].id])?.id).toBe(TIPS[1].id)
    expect(nextTip(TIPS.map((t) => t.id))).toBeNull()
  })
  it('is due once a day, only after the tour, only while on and while some are left', () => {
    const g = { tipsOn: true, tourDone: true, seen: [] as string[], lastTip: '2026-03-01' }
    expect(tipDue(g, '2026-03-02')).toBe(true)
    expect(tipDue(g, '2026-03-01')).toBe(false)
    expect(tipDue({ ...g, tourDone: false }, '2026-03-02')).toBe(false)
    expect(tipDue({ ...g, tipsOn: false }, '2026-03-02')).toBe(false)
    expect(tipDue({ ...g, seen: TIPS.map((t) => t.id) }, '2026-03-02')).toBe(false)
  })
})
