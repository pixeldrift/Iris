import { addDays, diffDays, fromISO, startOfWeek, today } from './dates'
import { formatClock } from './locale'
import { graceToday } from './dayend'
import { isPastEvent } from './schedule'
import { currentOccurrence, repeatOf, repeatStreak, taskOnDate } from './recurrence'
import { goalUrgency } from './goal'
import { descendantIds } from './folders'
import type { Folder, Scope, SortKey, Task } from './types'

export const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

let autoUrgency = true
/** Whether urgency rises by itself as a deadline nears (a setting; kept here so the pure code can see it). */
export const setAutoUrgency = (on: boolean) => {
  autoUrgency = on
}

/** What a deadline calls for, 0 when it is far off: 0.9 on the day, 0.71 two days before, about 0.3 a week before, none beyond two weeks; overdue is 0.95. */
export function urgencyRamp(due: string | null, now = today()): number {
  if (!due) return 0
  const d = diffDays(now, due)
  if (d < 0) return 0.95
  if (d >= 14) return 0
  return 0.9 * Math.pow(1 - d / 14, 1.5)
}

/**
 * The urgency actually used: the higher of what you set and what the deadline calls for (unless that is switched off, or the
 * item is finished). Your own value is never lowered or changed.
 */
export function effectiveUrgency(t: Pick<Task, 'urgency'> & Partial<Pick<Task, 'due' | 'status' | 'repeat' | 'log'>>, now = today()): number {
  if (!autoUrgency || t.status === 'done') return t.urgency
  // (a counted repeat that is behind gets more pressing as its week runs out)
  const g = t.repeat && t.log ? goalUrgency({ repeat: t.repeat, log: t.log }, now) : 0
  return Math.max(t.urgency, urgencyRamp(t.due ?? null, now), g)
}

/** One soft number for "how much this wants your attention". */
export function weightOf(t: Pick<Task, 'importance' | 'urgency'> & Partial<Pick<Task, 'due' | 'status' | 'repeat' | 'log'>>): number {
  return clamp01(t.importance * 0.6 + effectiveUrgency(t) * 0.4)
}

/** Dropping a task on a near date makes it a little more pressing, never less. */
export function urgencyForDue(current: number, due: string | null, now = today()): number {
  if (!due) return current
  const d = diffDays(now, due)
  if (d <= 0) return Math.max(current, 0.9)
  if (d <= 2) return Math.max(current, 0.75)
  if (d <= 7) return Math.max(current, 0.5)
  return current
}

/** The day a task shows up on in the calendar: the day you chose, else its deadline. */
export function plannedDate(t: Task, now = today()): string | null {
  return repeatOf(t) ? currentOccurrence(t, now) : (t.day ?? t.due ?? null)
}

/**
 * A function that says whether a task is in a scope, with the scope's folders worked out once (a group's descendants, which
 * filters of the same kind count) instead of for every task. Use this for lists; `matchesScope` is the one-off form.
 */
export function scopeMatcher(scope: Scope, folders: Folder[]): (task: Task) => boolean {
  switch (scope.type) {
    case 'multi': {
      // a group that has since been deleted no longer counts as a filter
      const known = new Set(folders.map((f) => f.id))
      const parts = scope.parts.filter((p) => p.type !== 'folder' || known.has(p.id))
      const byKind = new Map<string, ((t: Task) => boolean)[]>()
      for (const p of parts) byKind.set(p.type, [...(byKind.get(p.type) ?? []), scopeMatcher(p, folders)])
      const groups = [...byKind.values()]
      return (t) => groups.every((fs) => fs.some((f) => f(t)))
    }
    case 'all':
    case 'contacts':
      return (t) => !t.archived
    case 'completed':
      return (t) => t.status === 'done' && completedDateMatches(t, scope)
    case 'overdue':
      return isLate
    case 'inbox':
      // Unsorted is the home for every task without a group, whether or not it has a date.
      return (t) => !t.archived && t.folderIds.length === 0
    case 'day':
      return (t) => !t.archived && taskOnDate(t, scope.date)
    case 'person':
      return (t) => !t.archived && t.personIds.includes(scope.id)
    case 'folder': {
      const ids = descendantIds(folders, scope.id)
      return (t) => !t.archived && t.folderIds.some((f) => ids.has(f))
    }
  }
}

/** Whether a completed task falls within the selected completion-date window. */
export function completedDateMatches(task: Pick<Task, 'completedAt'>, scope: Extract<Scope, { type: 'completed' }>): boolean {
  if (scope.period === 'all' || !scope.period) return true
  if (task.completedAt == null) return false
  const date = today(new Date(task.completedAt))
  const now = today()
  if (scope.period === 'today') return date === now
  if (scope.period === 'week') return date >= startOfWeek(now) && date <= now
  if (scope.period === 'month') return date >= `${now.slice(0, 7)}-01` && date <= now
  const from = scope.from ?? '0000-01-01'
  const to = scope.to ?? '9999-12-31'
  return date >= from && date <= to
}

export const matchesScope = (task: Task, scope: Scope, folders: Folder[]): boolean => scopeMatcher(scope, folders)(task)

export function filterTasks(tasks: Task[], scope: Scope, folders: Folder[], showDone: boolean): Task[] {
  const inScope = scopeMatcher(scope, folders)
  return tasks.filter((t) => (scope.type === 'completed' || showDone || t.status !== 'done') && inScope(t))
}

const byDue = (a: Task, b: Task) => (a.due ?? a.day ?? '9999').localeCompare(b.due ?? b.day ?? '9999')

/** Priorities that differ by less than a hundredth of a percent are the same (so a number worked out by hand ties with the one it was matched to). */
const same = (v: number) => Math.round(v * 1e4)

const SIZE_RANK = { quick: 0, small: 1, medium: 2, big: 3 } as const

export function sortTasks(tasks: Task[], key: SortKey, desc: boolean, folders: Folder[] = [], secondaryKey: SortKey | null = null): Task[] {
  const dir = desc ? -1 : 1
  const compareKey = (a: Task, b: Task, sortKey: SortKey): number => {
    if (sortKey === 'group') {
      const groupA = folders.find((f) => f.id === a.folderIds[0])?.name ?? null
      const groupB = folders.find((f) => f.id === b.folderIds[0])?.name ?? null
      // Ungrouped items stay at the end in either direction.
      if (groupA === null && groupB !== null) return 1
      if (groupA !== null && groupB === null) return -1
      return (groupA ?? '').localeCompare(groupB ?? '') * dir
    }
    if (sortKey === 'size') {
      // the biggest first (Reversed: the quickest first); what has no size yet stays at the end either way
      const ra = a.size ? SIZE_RANK[a.size] : -1
      const rb = b.size ? SIZE_RANK[b.size] : -1
      if (ra < 0 && rb >= 0) return 1
      if (ra >= 0 && rb < 0) return -1
      return (rb - ra) * dir
    }
    if (sortKey === 'manual') {
      // Placed items follow their rank; unplaced items fall back to priority.
      if (a.rank != null && b.rank != null) return (a.rank - b.rank) * dir
      if (a.rank != null) return -1 * dir
      if (b.rank != null) return 1 * dir
      return (weightOf(b) - weightOf(a)) * dir
    }
    const cmp: Record<Exclude<SortKey, 'group' | 'manual' | 'size'>, (a: Task, b: Task) => number> = {
      flow: (a, b) => same(weightOf(b)) - same(weightOf(a)),
      due: byDue,
      created: (a, b) => a.createdAt - b.createdAt,
      title: (a, b) => a.title.localeCompare(b.title),
      importance: (a, b) => same(b.importance) - same(a.importance),
      urgency: (a, b) => effectiveUrgency(b) - effectiveUrgency(a),
    }
    return cmp[sortKey](a, b) * dir
  }

  return [...tasks].sort((a, b) => {
    const primary = compareKey(a, b, key)
    if (primary) return primary
    if (secondaryKey && secondaryKey !== key) {
      const secondary = compareKey(a, b, secondaryKey)
      if (secondary) return secondary
    }
    // Items dragged among equals keep the order they were put in; then alphabetical order is the final tiebreaker, independent of sort direction.
    if (a.tie != null && b.tie != null && a.tie !== b.tie) return a.tie - b.tie
    return a.title.localeCompare(b.title) || a.createdAt - b.createdAt
  })
}

/** Radius in px for a pond bubble. `scale` false = every bubble the same size. */
export function bubbleRadius(t: Task, scale: boolean): number {
  if (!scale) return 52
  return Math.round(44 + weightOf(t) * 44)
}

export function isOverdue(t: Task, now = today()): boolean {
  // (the real today follows the person's day-end hour: before it, yesterday is not over yet)
  const cut = now === today() ? graceToday() : now
  return t.status !== 'done' && ((!!t.due && t.due < cut) || (!!t.day && t.day < cut))
}

/** Late and still open: a dated task past its date, or an event that has ended and was not checked off (a repeating one is not: it has its log). */
export function isLate(t: Task): boolean {
  return t.status !== 'done' && !t.archived && !t.draft && !repeatOf(t) && t.kind !== 'idea' && (isOverdue(t) || isPastEvent(t))
}

/** First date on or after `from` that falls on one of `days` (0 = Sunday). Any day when unrestricted. */
export function nextAllowedDay(from: string, days: number[] | null | undefined): string {
  if (!days || days.length === 0) return from
  for (let i = 0; i < 14; i++) {
    const d = addDays(from, i)
    if (days.includes(fromISO(d).getDay())) return d
  }
  return from
}

/**
 * Where an unfinished task planned for a past day should move to, or null to
 * leave it alone. It lands on the next day it can be done (today at the
 * earliest), unless that would be after its deadline: then it stays put and
 * shows as overdue.
 */
export function rolloverDay(t: Task, now = today()): string | null {
  if (t.kind === 'event' || (t.day && t.time) || repeatOf(t)) return null // anything at a set time is at its time; a series just repeats
  if (t.status === 'done' || !t.day || t.rollover === false || t.day >= now) return null
  const next = nextAllowedDay(now, t.days)
  if (t.due && next > t.due) return null
  return next
}

/** Effective start/end for the timeline; falls back to a gentle 1-day span. */
export function spanOf(t: Task): { start: string; end: string } | null {
  if (!t.due && !t.start && !t.day) return null
  const end = t.due ?? t.day ?? addDays(t.start!, 1)
  let start = t.start ?? end
  if (start > end) start = end
  return { start, end }
}

/** `15:30` -> `3:30 pm`, `09:00` -> `9 am`. */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  return formatClock(h, m)
}

/** Consecutive occurrences done (a habit's streak). */
export const habitStreak = (t: Task, now = today()): number => repeatStreak(t, now)

/** Everyone a task is given to (the older single `assigneeId` counts too). */
export const assigneesOf = (t: Pick<Task, 'assigneeIds' | 'assigneeId'>): string[] => t.assigneeIds ?? (t.assigneeId ? [t.assigneeId] : [])

/** Does the task have a reminder, a deadline reminder or an alert still waiting to go off? */
export const reminderPending = (t: Pick<Task, 'remindAt' | 'reminded' | 'dueRemindAt' | 'dueReminded' | 'alerts'>): boolean =>
  (t.remindAt !== null && !t.reminded) || (t.dueRemindAt != null && !t.dueReminded) || (t.alerts?.length ?? 0) > 0

/** A task's group and person tags in the order they were added (ones with no recorded order follow: groups, then people). */
export function tagsOf(t: Pick<Task, 'folderIds' | 'personIds' | 'tagOrder'>): { kind: 'folder' | 'person'; id: string }[] {
  const all = [...t.folderIds.map((id) => ({ kind: 'folder' as const, id })), ...t.personIds.map((id) => ({ kind: 'person' as const, id }))]
  const rank = new Map((t.tagOrder ?? []).map((id, i) => [id, i]))
  return all.map((x, i) => ({ x, i })).sort((a, b) => (rank.get(a.x.id) ?? 1e6) - (rank.get(b.x.id) ?? 1e6) || a.i - b.i).map((o) => o.x)
}

/**
 * Dragging an item to a new place in a list sorted by priority (or importance) changes its importance so that it sorts there. Nothing else is touched:
 * it takes the value halfway between the items above and below it, or, at an end, the same value as the item next to it (a tie, which its place settles).
 * (If importance alone cannot get it there, because the item next to it is more urgent and it is already at 100% or 0%, its own urgency moves too.)
 * Where that is a tie, the items of exactly equal priority are given an order (`tie`) that keeps the dragged one where it was dropped, so a list full of
 * 100% items can still be put in order without lowering anyone. `others` are the other items as shown (top to bottom), `at` where it was dropped among them.
 */
export function priorityDrop(others: Task[], at: number, dragged: Task, key: 'flow' | 'importance'): { importance: number; urgency?: number; ties: Record<string, number> } | null {
  const value = (t: Task) => (key === 'flow' ? weightOf(t) : t.importance)
  const above = others[at - 1]
  const below = others[at]
  if (!above && !below) return null
  const want = above && below ? (value(above) + value(below)) / 2 : value((above ?? below)!)
  // the importance that gives that value (it cannot go outside 0 to 100%, so an item with a lot of urgency can only be pulled so far down)
  const importance = key === 'flow' ? clamp01((want - 0.4 * effectiveUrgency(dragged)) / 0.6) : clamp01(want)
  // priority is importance and urgency together: when importance alone cannot reach the place (it is already at 100% or 0%, and the neighbour is more or less
  // urgent), the urgency you set is moved too, by the rest of the way
  let urgency: number | undefined
  if (key === 'flow' && same(value({ ...dragged, importance })) !== same(want)) {
    const need = clamp01((want - 0.6 * importance) / 0.4)
    if (Math.abs(need - dragged.urgency) > 1e-9) urgency = need
  }
  const got = value({ ...dragged, importance, ...(urgency !== undefined ? { urgency } : {}) })
  const tied = others.map((t, i) => ({ t, i })).filter(({ t }) => same(value(t)) === same(got))
  const ties: Record<string, number> = {}
  if (tied.length) {
    const at2 = Math.min(tied.length, Math.max(0, at - tied[0].i))
    const order = [...tied.map(({ t }) => t.id)]
    order.splice(at2, 0, dragged.id)
    order.forEach((id, k) => (ties[id] = k * 1024))
  }
  return { importance, ...(urgency !== undefined ? { urgency } : {}), ties }
}
