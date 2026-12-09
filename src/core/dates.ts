import { formatDate } from './locale'

// Dates are plain `YYYY-MM-DD` strings in local time: no timezone surprises.

export const pad = (n: number) => String(n).padStart(2, '0')

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const today = (now = new Date()) => toISO(now)

export function addDays(s: string, n: number): string {
  const d = fromISO(s)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

export function diffDays(a: string, b: string): number {
  const ms = fromISO(b).getTime() - fromISO(a).getTime()
  return Math.round(ms / 86_400_000)
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** 1 -> "st", 2 -> "nd", 3 -> "rd", 4 -> "th"… (11th, 12th, 13th included). */
export function ordinalSuffix(n: number): string {
  if (n % 100 >= 11 && n % 100 <= 13) return 'th'
  return ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
}

export function weekdayName(s: string): string {
  return WEEKDAYS[fromISO(s).getDay()]
}

/** "Yesterday", "Today", "Tomorrow", then weekday names. */
export function dayLabel(date: string, now = today()): string {
  const diff = diffDays(now, date)
  if (diff === -1) return 'Yesterday'
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  return weekdayName(date)
}

/** The small hint that goes beside a day's name: "yesterday", "today", "tomorrow", or nothing for any other day. */
export function dayHint(date: string, now = today()): 'yesterday' | 'today' | 'tomorrow' | null {
  const diff = diffDays(now, date)
  return diff === -1 ? 'yesterday' : diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : null
}

export function shortDate(s: string): string {
  return formatDate(s)
}

/** Friendly relative label for chips: "Thu", "Mar 4", "Yesterday"... */
export function relativeLabel(s: string, now = today()): string {
  const diff = diffDays(now, s)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  if (diff > 1 && diff < 7) return weekdayName(s).slice(0, 3)
  return shortDate(s)
}

/** The weekday a week begins on (0 = Sunday, 1 = Monday ... 6 = Saturday): the person's setting, kept in step by `state/prefs`. */
let weekBegins = 0
export const setWeekBegins = (d: number) => {
  weekBegins = ((Math.round(d) % 7) + 7) % 7
}
/** The first day of the person's week (their setting): for "this week" and a weekly goal. Calendars do not use it: see `startOfCalendarWeek`. */
export function startOfWeek(s: string): string {
  const d = fromISO(s)
  return addDays(s, -((d.getDay() - weekBegins + 7) % 7))
}

/** The weekdays (0 = Sunday ... 6 = Saturday) in the order the person's week runs (for weekly repeats): from the day their week begins on. */
export const weekdayOrder = (): number[] => Array.from({ length: 7 }, (_, i) => (weekBegins + i) % 7)

/** The Sunday on or before a date: the first column of every calendar grid, whatever day the person's week begins on. */
export const startOfCalendarWeek = (s: string): string => addDays(s, -fromISO(s).getDay())

/** The 6x7 grid of dates shown for a month: always Sunday first. */
export function monthGrid(year: number, month: number): string[] {
  const first = toISO(new Date(year, month, 1))
  const start = startOfCalendarWeek(first)
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}
