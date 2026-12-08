import { addDays, toISO, today, startOfWeek, fromISO } from './dates'
import type { Task } from './types'

/** A goal is a repeat that asks for a number of times in each day, week or month, on no particular day: "work out three times a week". */
export const goalOf = (t: Pick<Task, 'repeat'>): { goal: number; freq: 'daily' | 'weekly' | 'monthly' } | null => {
  const r = t.repeat
  if (!r || !r.goal || r.goal < 1 || (r.freq !== 'daily' && r.freq !== 'weekly' && r.freq !== 'monthly')) return null
  return { goal: Math.round(r.goal), freq: r.freq }
}

type Freq = 'daily' | 'weekly' | 'monthly'

/** The first and last day of the day, week (as the person's week begins) or month that holds `now`. */
export function periodOf(freq: Freq, now: string): { from: string; to: string } {
  if (freq === 'daily') return { from: now, to: now }
  if (freq === 'weekly') {
    const from = startOfWeek(now)
    return { from, to: addDays(from, 6) }
  }
  const d = fromISO(now)
  return { from: toISO(new Date(d.getFullYear(), d.getMonth(), 1)), to: toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0)) }
}

const inPeriod = (t: Task, p: { from: string; to: string }) => t.log.filter((d) => d >= p.from && d <= p.to).length

export interface GoalProgress {
  done: number
  goal: number
  freq: Freq
  met: boolean
}

/** How many times so far in this period, out of how many. */
export function goalProgress(t: Task, now: string = today()): GoalProgress | null {
  const g = goalOf(t)
  if (!g) return null
  const done = inPeriod(t, periodOf(g.freq, now))
  return { done, goal: g.goal, freq: g.freq, met: done >= g.goal }
}

const PER = { daily: 'today', weekly: 'this week', monthly: 'this month' } as const

/** "1 of 3 this week" (or "Done this week" once it is met). */
export function goalText(p: GoalProgress): string {
  return p.met ? `Done ${PER[p.freq]}${p.done > p.goal ? ` · ${p.done}` : ''}` : `${p.done} of ${p.goal} ${PER[p.freq]}`
}

/** Consecutive periods in which the goal was met, counting back (the one in progress counts when it is already met, and never breaks the run). */
export function goalStreak(t: Task, now: string = today()): number {
  const g = goalOf(t)
  if (!g) return 0
  let p = periodOf(g.freq, now)
  let n = 0
  if (inPeriod(t, p) >= g.goal) n++
  // (never further back than the log goes)
  const first = t.log.length ? [...t.log].sort()[0] : null
  for (let i = 0; first && i < 1000; i++) {
    const prevEnd = addDays(p.from, -1)
    if (prevEnd < first) break
    p = periodOf(g.freq, prevEnd)
    if (inPeriod(t, p) >= g.goal) n++
    else break
  }
  return n
}

/** "3 times a week", "Twice a day", "Once a month". */
export function describeGoal(goal: number, freq: Freq): string {
  const per = freq === 'daily' ? 'day' : freq === 'weekly' ? 'week' : 'month'
  return `${goal === 1 ? 'Once' : goal === 2 ? 'Twice' : `${goal} times`} a ${per}`
}
