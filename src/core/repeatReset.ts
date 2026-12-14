import { currentOccurrence, repeatOf } from './recurrence'
import { goalOf, periodOf } from './goal'
import type { Task } from './types'

/**
 * What a repeating task's checklist belongs to: the day, week or month of a goal, or the date of the occurrence in play
 * (a weekly task's due date marks its week). When it changes, the checklist starts again.
 */
export function listPeriodKey(t: Task, now: string): string | null {
  if (!repeatOf(t)) return null
  const g = goalOf(t)
  return g ? periodOf(g.freq, now, g.begins).from : currentOccurrence(t, now)
}

/**
 * Tasks whose checklist belongs to a period that has ended: every entry is unticked and the new period is stamped, so a new batch
 * starts even if the last one was not finished. (The first time a task is seen it is only stamped, never wiped.)
 * Returns the changed tasks, by id; nothing for tasks that are still in their period.
 */
export function rollLists(tasks: Task[], now: string): Map<string, Partial<Task>> {
  const out = new Map<string, Partial<Task>>()
  for (const t of tasks) {
    if (!t.items?.length) continue
    const key = listPeriodKey(t, now)
    if (!key || t.itemsFor === key) continue
    out.set(t.id, { itemsFor: key, ...(t.itemsFor && t.items.some((i) => i.done) ? { items: t.items.map((i) => (i.done ? { ...i, done: false } : i)) } : {}) })
  }
  return out
}
