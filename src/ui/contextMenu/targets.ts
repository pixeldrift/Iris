import { realId } from '../../core/instances'
import { useStore } from '../../state/store'

export type CtxTarget = { kind: 'task' | 'folder' | 'person' | 'day' | 'blank'; id: string }

/** Everything that can say "this is a task / group / person / day". `data-ctx="kind:id"` is the plain way; the rest were there already. */
const SEL = '[data-ctx],[data-lift-id],[data-task-id],[data-task],[data-folder-row],[data-hub],[data-person-grip],[data-drop]'

function read(n: Element): CtxTarget | null {
  const s = useStore.getState()
  const has = {
    task: (id: string) => s.tasks.some((t) => t.id === id),
    folder: (id: string) => s.folders.some((f) => f.id === id),
    person: (id: string) => s.people.some((p) => p.id === id),
  }
  const pair = (v: string | null | undefined): CtxTarget | null => {
    if (!v) return null
    const i = v.indexOf(':')
    if (i < 0) return null
    const kind = v.slice(0, i)
    const id = v.slice(i + 1)
    if (kind === 'task' && has.task(realId(id))) return { kind, id: realId(id) }
    if (kind === 'folder' && has.folder(id)) return { kind, id }
    if (kind === 'person' && has.person(id)) return { kind, id }
    if (kind === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(id)) return { kind, id }
    return null
  }
  const el = n as HTMLElement
  const d = el.dataset
  return (
    pair(d.ctx) ??
    pair(d.liftId) ??
    pair(d.drop) ??
    (d.taskId && has.task(realId(d.taskId)) ? { kind: 'task', id: realId(d.taskId) } : null) ??
    (d.task && has.task(d.task) ? { kind: 'task', id: d.task } : null) ??
    (d.folderRow && has.folder(d.folderRow) ? { kind: 'folder', id: d.folderRow } : null) ??
    (d.hub ? (pair(d.hub) ?? (has.folder(d.hub) ? { kind: 'folder' as const, id: d.hub } : null)) : null) ??
    (d.personGrip && has.person(d.personGrip) ? { kind: 'person', id: d.personGrip } : null)
  )
}

/** What a right-click landed on: the nearest thing around it that is a task, group, person or day; else (inside the views) empty space. */
export function resolveTarget(el: Element): CtxTarget | null {
  let n = el.closest(SEL)
  while (n) {
    const t = read(n)
    if (t) return t
    n = n.parentElement?.closest(SEL) ?? null
  }
  if (el.closest('[data-ctx-blank]') && !el.closest('canvas')) return { kind: 'blank', id: '' }
  return null
}

/** Places that keep the browser's own menu (copy, paste, open link in a new tab). */
export const keepsNative = (el: Element) => !!el.closest('input, textarea, select, [contenteditable="true"], a[href], video, audio, [data-pop], [data-popover], [role="dialog"], [data-native-menu]')
