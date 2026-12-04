// A task that has just been put in a shared group is not sent for a few seconds, so there is time to change one's mind (and nobody is told in the meantime).
// Nothing here talks to the server: the sync leaves held tasks out of what it sends, and sends them once the time is up.

export const HOLD_MS = 7000

const until = new Map<string, number>()
let armed = false
let onEnd: (() => void) | null = null

/** Hold a task back from being sent for a few seconds. */
export function holdTask(taskId: string, ms = HOLD_MS) {
  until.set(taskId, Date.now() + ms)
  setTimeout(() => onEnd?.(), ms + 150)
}

/** Let go of a hold now (the task was taken back out of the shared group, or the hold is no longer wanted). */
export const releaseTask = (taskId: string) => void until.delete(taskId)

/** Send what was waiting now (a hold was let go of early). */
export const kickHolds = () => onEnd?.()

/** The tasks being held right now. */
export function heldTasks(now = Date.now()): string[] {
  for (const [id, t] of until) if (t <= now) until.delete(id)
  return [...until.keys()]
}

/**
 * Holds only begin once the first sync of this session is done: what was already in a shared group when the app opened, or arrived with the first
 * pull, is not "just put there". `end` is called when a hold runs out, to send what was waiting.
 */
export function armHolds(end: (() => void) | null) {
  armed = end !== null
  onEnd = end
  if (!end) until.clear()
}
export const holdsArmed = () => armed
