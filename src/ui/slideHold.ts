import { useSyncExternalStore } from 'react'
import type { Task } from '../core/types'

/**
 * While a finger is on a progress bar, the item keeps its place in the Progress board: it moves to its new column only on release
 * (the percent itself changes at once). `holdStage` is where it was when the press began.
 */
type Held = Pick<Task, 'stage' | 'status'>
const held = new Map<string, Held>()
const listeners = new Set<() => void>()
let version = 0
const emit = () => {
  version++
  listeners.forEach((l) => l())
}

export function holdPlace(task: Task) {
  if (held.has(task.id)) return
  held.set(task.id, { stage: task.stage, status: task.status })
  emit()
}
export function releasePlace(id: string) {
  if (held.delete(id)) emit()
}

/** The held place for each item being slid, re-read when one is taken up or let go. */
export function useHeldPlaces(): (t: Task) => Held {
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => version,
  )
  return (t) => held.get(t.id) ?? t
}
