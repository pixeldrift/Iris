import type { Task, TaskSize } from './types'

// How big a task is: four steps, not minutes ("sweep the back steps" against "build a deck for the back door" is easy to say; a number of minutes is not).
// Pure, so it can be tested and later used to suggest what to do next (docs/ROADMAP.md).

export const SIZES: { id: TaskSize; label: string; hint: string; /** a rough middle, in minutes, for fitting tasks into the time that is free */ minutes: number }[] = [
  { id: 'quick', label: 'Quick', hint: 'a few minutes', minutes: 5 },
  { id: 'small', label: 'Small', hint: 'under an hour', minutes: 30 },
  { id: 'medium', label: 'Medium', hint: 'a few hours', minutes: 180 },
  { id: 'big', label: 'Big', hint: 'days or more', minutes: 1440 },
]

export const isSize = (v: unknown): v is TaskSize => SIZES.some((s) => s.id === v)

/** The size to reason with: what was said, else small. */
export const sizeOf = (t: Pick<Task, 'size'>): TaskSize => (isSize(t.size) ? t.size : 'small')

/** True only when someone has chosen a size (an untouched task is "small" for planning but shows nothing). */
export const hasSize = (t: Pick<Task, 'size'>): boolean => isSize(t.size)

export const sizeInfo = (id: TaskSize) => SIZES.find((s) => s.id === id)!

/** Whether a task of this size fits in the minutes free (a big one never "fits": it is broken into a first step instead). */
export const fitsIn = (t: Pick<Task, 'size'>, minutesFree: number): boolean => {
  const s = sizeOf(t)
  return s !== 'big' && sizeInfo(s).minutes <= minutesFree
}
