import { describe, expect, it } from 'vitest'
import { rollLists } from './repeatReset'
import { normalizeTask } from './normalize'
import type { Task } from './types'

const item = (id: string, done: boolean) => ({ id, text: id, done })
const weekly = (over: Partial<Task>): Task => ({ ...normalizeTask({ id: 'g', title: 'Gym' }), kind: 'list', repeat: { freq: 'weekly', interval: 1, from: '2026-12-02' } as Task['repeat'], items: [item('a', true), item('b', false), item('c', false)], ...over })

describe('a repeating checklist starts again each period', () => {
  it('stamps a task it has not seen, without wiping it', () => {
    const t = weekly({})
    const ch = rollLists([t], '2026-12-03').get(t.id)!
    expect(ch.itemsFor).toBe('2026-12-09')
    expect(ch.items).toBeUndefined()
  })
  it('keeps the ticks while the occurrence is the same, and unticks them once it has passed (even if not all were done)', () => {
    const t = weekly({ itemsFor: '2026-12-09' })
    expect(rollLists([t], '2026-12-08').size).toBe(0) // the day before: same occurrence in play
    expect(rollLists([t], '2026-12-09').size).toBe(0) // on the day itself
    const ch = rollLists([t], '2026-12-10').get(t.id)! // after it: the next week's batch
    expect(ch.itemsFor).toBe('2026-12-16')
    expect(ch.items!.every((i) => !i.done)).toBe(true)
  })
  it('a weekly goal rolls at the start of its week', () => {
    const t = weekly({ repeat: { freq: 'weekly', interval: 1, from: '2026-12-02', goal: 3 } as Task['repeat'], itemsFor: '2026-12-06' })
    expect(rollLists([t], '2026-12-12').size).toBe(0)
    expect(rollLists([t], '2026-12-13').get(t.id)!.itemsFor).toBe('2026-12-13')
  })
  it('a repeating count goes back to 0 for the new batch', () => {
    const t = weekly({ items: [], tally: { done: 2, total: 3 }, progress: 67, status: 'doing', itemsFor: '2026-12-09' })
    expect(rollLists([t], '2026-12-09').size).toBe(0)
    expect(rollLists([t], '2026-12-10').get(t.id)!.restart).toBe(true)
  })
})
