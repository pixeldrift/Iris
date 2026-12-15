import type { Task } from './types'

/** "Sweep floor" -> "Sweep floor 2" (then 3, 4...): the first number not already taken by a task with the same base name. A title already ending in a number counts from it. */
export function copyTitle(title: string, tasks: Pick<Task, 'title'>[]): string {
  const m = /^(.*?)\s+(\d+)$/.exec(title.trim())
  const base = (m ? m[1] : title.trim()) || 'Untitled'
  const used = new Set(tasks.map((t) => t.title.trim().toLowerCase()))
  let n = m ? Number(m[2]) + 1 : 2
  while (used.has(`${base} ${n}`.toLowerCase())) n++
  return `${base} ${n}`
}

/** What a copy starts without: ticks, progress and counts, finished state, and the reminders that already went off. */
export function freshCopy(t: Task): Partial<Task> {
  return {
    status: 'todo',
    stage: undefined,
    progress: t.progress == null ? t.progress : 0,
    completedAt: null,
    archived: false,
    log: [],
    reminded: false,
    alertsDone: [],
    dueReminded: false,
    tally: t.tally ? { ...t.tally, done: 0 } : t.tally,
    items: t.items.map((i) => ({ ...i, done: false })),
    itemsFor: undefined,
    createdAt: Date.now(),
  }
}
