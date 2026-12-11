import { canonPerson } from './people'
import { isSize } from './size'
import type { Folder, Person, Task } from './types'

// Rows from the server may come from an older (or newer) build of the app. Fill in anything missing
// with the same defaults a fresh item gets, so the rest of the app can rely on every field being there.

/**
 * A "habit" was a task that repeats: it is now just that (a task with a repeat). An older copy (on a device, or from a device that has not
 * updated) is turned into one: every day, or on the weekdays it ran, from the day it was made.
 */
export function withoutHabit<T extends { kind: string; repeat?: unknown; days?: number[] | null; createdAt?: number }>(t: T): T {
  if (t.kind !== 'habit') return t
  const d = new Date(t.createdAt || Date.now())
  const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const repeat = t.repeat ?? (t.days?.length ? { freq: 'weekly', interval: 1, byDay: t.days, from } : { freq: 'daily', interval: 1, from })
  return { ...t, kind: 'task', repeat, days: null }
}

export function normalizeTask(raw: Record<string, unknown>): Task {
  return withoutHabit({
    id: '',
    title: '',
    notes: '',
    kind: 'task',
    items: [],
    listStyle: 'check',
    time: null,
    endTime: null,
    place: '',
    log: [],
    repeat: null,
    alerts: [],
    alertsDone: [],
    remindAt: null,
    reminded: false,
    status: 'todo',
    importance: 0.5,
    urgency: 0.3,
    x: 0.5,
    y: 0.5,
    start: null,
    due: null,
    day: null,
    rollover: true,
    days: null,
    folderIds: [],
    personIds: [],
    createdAt: 0,
    completedAt: null,
    ...raw,
    ...(Array.isArray(raw.images) && raw.images.length && raw.image === undefined ? { image: raw.images[0] as string } : {}),
    // (a size from a newer build that this one does not know is simply not said)
    ...('size' in raw && !isSize(raw.size) ? { size: null } : {}),
  } as Task)
}

export function normalizeFolder(raw: Record<string, unknown>): Folder {
  return { id: '', name: '', parentId: null, hue: 285, shape: 'blossom', sort: 0, createdAt: 0, ...raw } as Folder
}

export function normalizePerson(raw: Record<string, unknown>): Person {
  return canonPerson({ id: '', name: '', phone: '', email: '', address: '', notes: '', hue: 285, favorite: false, createdAt: 0, ...raw } as Person)
}
