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
 * Tasks whose checklist or count belongs to a period that has ended: every entry is unticked, a count (restart) goes back to 0, and the new period is stamped, so a new batch
 * starts even if the last one was not finished. (The first time a task is seen it is only stamped, never wiped.)
 * Returns the changed tasks, by id; nothing for tasks that are still in their period.
 */
export function rollLists(tasks: Task[], now: string): Map<string, Partial<Task> & { restart?: boolean }> {
  const out = new Map<string, Partial<Task> & { restart?: boolean }>()
  for (const t of tasks) {
    const counts = !!t.tally // ("3 times": a count, with its plus button)
    if (!t.items?.length && !counts) continue
    const key = listPeriodKey(t, now)
    if (!key || t.itemsFor === key) continue
    const rolled = !!t.itemsFor // (a first sighting only stamps)
    out.set(t.id, {
      itemsFor: key,
      ...(rolled && t.items?.some((i) => i.done) ? { items: t.items.map((i) => (i.done ? { ...i, done: false } : i)) } : {}),
      ...(rolled && counts && (t.tally!.done > 0 || (t.progress ?? 0) > 0 || t.status !== 'todo') ? { restart: true } : {}),
    })
  }
  return out
}
