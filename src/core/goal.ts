import { addDays, diffDays, toISO, today, startOfWeek, fromISO } from './dates'
import type { Task } from './types'

/** A goal is a repeat that asks for a number of times in each day, week or month, on no particular day: "work out three times a week". */
export const goalOf = (t: Pick<Task, 'repeat'>): { goal: number; freq: 'daily' | 'weekly' | 'monthly'; begins?: number } | null => {
  const r = t.repeat
  if (!r || !r.goal || r.goal < 1 || (r.freq !== 'daily' && r.freq !== 'weekly' && r.freq !== 'monthly')) return null
  return { goal: Math.round(r.goal), freq: r.freq, begins: r.begins }
}

type Freq = 'daily' | 'weekly' | 'monthly'

/**
 * The first and last day of the day, week or month that holds `now`. A week begins as the person's settings say, a month on the 1st,
 * unless the task has its own `begins` (a weekday 0-6, or a day of the month 1-28).
 */
export function periodOf(freq: Freq, now: string, begins?: number): { from: string; to: string } {
  if (freq === 'daily') return { from: now, to: now }
  const d = fromISO(now)
  if (freq === 'weekly') {
    const from = begins == null ? startOfWeek(now) : addDays(now, -((d.getDay() - begins + 7) % 7))
    return { from, to: addDays(from, 6) }
  }
  const b = begins && begins > 1 ? begins : 1
  const start = new Date(d.getFullYear(), d.getMonth() - (d.getDate() < b ? 1 : 0), b)
  return { from: toISO(start), to: toISO(new Date(start.getFullYear(), start.getMonth() + 1, b - 1)) }
}

const inPeriod = (t: Task, p: { from: string; to: string }) => t.log.filter((d) => d >= p.from && d <= p.to).length

export interface GoalProgress {
  done: number
  goal: number
  freq: Freq
  met: boolean
  /** The period this is counted in. */
  from: string
  to: string
}

/** How many times so far in this period, out of how many. */
export function goalProgress(t: Task, now: string = today()): GoalProgress | null {
  const g = goalOf(t)
  if (!g) return null
  const p = periodOf(g.freq, now, g.begins)
  const done = inPeriod(t, p)
  return { done, goal: g.goal, freq: g.freq, met: done >= g.goal, ...p }
}

const PER = { daily: 'today', weekly: 'this week', monthly: 'this month' } as const

const WORD = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' } as const

/** "Weekly" (what a goal's date chip says: it is not due on any one day), or "Done this week" once it is met. */
export function goalText(p: GoalProgress): string {
  return p.met ? `Done ${PER[p.freq]}${p.done > p.goal ? ` · ${p.done}` : ''}` : WORD[p.freq]
}

/** How pressing an unmet goal is, 0 to 1: it grows as the period runs out, faster the further behind it is. */
export function goalUrgency(t: Pick<Task, 'repeat' | 'log'>, now: string = today()): number {
  const g = goalProgress(t as Task, now)
  if (!g || g.met) return 0
  const len = diffDays(g.from, g.to) + 1
  const elapsed = (diffDays(g.from, now) + 1) / len
  return Math.min(0.9, 0.15 + 0.75 * elapsed * ((g.goal - g.done) / g.goal))
}

/** Consecutive periods in which the goal was met, counting back (the one in progress counts when it is already met, and never breaks the run). */
export function goalStreak(t: Task, now: string = today()): number {
  const g = goalOf(t)
  if (!g) return 0
  let p = periodOf(g.freq, now, g.begins)
  let n = 0
  if (inPeriod(t, p) >= g.goal) n++
  // (never further back than the log goes)
  const first = t.log.length ? [...t.log].sort()[0] : null
  for (let i = 0; first && i < 1000; i++) {
    const prevEnd = addDays(p.from, -1)
    if (prevEnd < first) break
    p = periodOf(g.freq, prevEnd, g.begins)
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
