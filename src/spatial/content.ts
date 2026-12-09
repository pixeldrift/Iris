// From the existing task map (groups, tasks) to what the workspace shows: which clusters, which tasks in them, and their places.
// Reads the task data; never writes to it.

import { childrenOf, pathOf } from '../core/folders'
import { countOf, hasProgress, progressOf } from '../core/progress'
import { isDoneNow } from '../core/recurrence'
import { dueInfo, dueLine } from '../core/rowModel'
import { effectiveUrgency } from '../core/tasks'
import { groupLook } from '../core/looks'
import { dayLabel } from '../core/dates'
import { instancesOf } from '../core/instances'
import type { Folder, Person, Scope, Task } from '../core/types'
import { bubbleHue } from '../ui/pond/hue'
import { arrangeFor, ensureLayout, LOOSE, type LayoutCluster, type LayoutTask } from './layout'
import type { SceneCluster, SceneTask } from './SpatialScene'
import type { SpatialLayoutData } from './types'

export const NONE = LOOSE

export interface SpatialContent {
  clusters: SceneCluster[]
  tasks: SceneTask[]
  layout: SpatialLayoutData
}

/** `arrange`: lay the groups out again for a screen of this shape (width over height) instead of keeping where they are. */
/** Which marks a card shows (see `CardInfo.marks`). */
function marksOf(t: Task): string {
  const bell = (t.remindAt !== null && !t.reminded) || (t.dueRemindAt != null && !t.dueReminded) || (t.alerts?.length ?? 0) > 0
  return `${bell ? 'b' : ''}${t.repeat ? 'r' : ''}${t.place.trim() ? 'p' : ''}${t.personIds.length ? 'u' : ''}`
}

export function buildContent(visible: Task[], allTasks: Task[], folders: Folder[], stored: SpatialLayoutData, arrange?: number, scope?: Scope, showEmpty = false, people: Person[] = []): SpatialContent {
  const have = new Set(folders.map((f) => f.id))
  // an item in several groups shows in each of them: one card (an "instance") per place, the one in its first group keyed by its own id
  // looking at one person or one day: what is shown is that person's (or that day's), in a box of its own named for it, the way a group's are
  const box0 = scope?.type === 'person' ? { id: `person:${scope.id}`, name: people.find((p) => p.id === scope.id)?.name ?? 'Person' } : scope?.type === 'day' ? { id: `day:${scope.date}`, name: dayLabel(scope.date) } : null
  const box = box0 && visible.length ? box0 : null // (nothing to show: no empty box)
  const items = box
    ? visible.map((t) => ({ t, key: t.id, cluster: box.id }))
    : visible.flatMap((t) => instancesOf(t, folders, scope).map((i) => ({ t, key: i.key, cluster: i.folderId === 'none' ? NONE : i.folderId })))
  // the clusters to show: every group with a task in it, and the groups above them (so the hierarchy reads)
  const shown = new Set<string>()
  if (box) shown.add(box.id)
  for (const { cluster: c } of items) {
    if (box) break
    // (a task in no group is not in a box: it sits loose on the wall, so there is no Unsorted group to show; in every other view it is in Unsorted)
    if (c === NONE) continue
    shown.add(c)
    for (const a of pathOf(folders, c)) shown.add(a.id)
  }
  // groups with nothing in them yet are drawn too when asked (somewhere to drop a card): all of them with everything in view, or the ones inside the group
  // being looked at; with any other filter on, what is empty is just what the filter left out
  if (showEmpty && !box) {
    const inside = (id: string) => pathOf(folders, id).some((f) => f.id === (scope as { id: string }).id)
    for (const f of folders) {
      if (!scope || scope.type === 'all' || (scope.type === 'folder' && inside(f.id))) {
        shown.add(f.id)
        for (const a of pathOf(folders, f.id)) if (!scope || scope.type !== 'folder' || inside(a.id)) shown.add(a.id)
      }
    }
  }
  // the order of the sidebar's tree, parents before children
  const order: string[] = []
  const walk = (parent: string | null) => {
    for (const f of childrenOf(folders, parent)) {
      order.push(f.id)
      walk(f.id)
    }
  }
  if (box) order.push(box.id)
  else walk(null)
  const parentOf = (id: string): string | null => {
    const f = folders.find((x) => x.id === id)
    let p = f?.parentId ?? null
    if (!f) return null
    while (p && !shown.has(p)) p = folders.find((x) => x.id === p)?.parentId ?? null
    return p
  }
  const counts = new Map<string, number>()
  for (const it of items) counts.set(it.cluster, (counts.get(it.cluster) ?? 0) + 1)
  const layoutClusters: LayoutCluster[] = order.filter((id) => shown.has(id)).map((id, i) => ({ id, parent: parentOf(id), depth: box ? 0 : pathOf(folders, id).length - 1, order: i }))
  const layoutTasks: LayoutTask[] = items.map((it) => ({ id: it.key, cluster: it.cluster }))
  const input = {
    clusters: layoutClusters,
    tasks: layoutTasks,
    // (every place any item shows, shown now or not: a place is only given up when the item, or its membership of that group, is really gone)
    allTaskIds: new Set(allTasks.flatMap((t) => instancesOf(t, folders).map((i) => i.key))),
    allClusterIds: new Set([...have, NONE, ...(box ? [box.id] : [])]),
  }
  const layout = arrange ? arrangeFor(stored, input, arrange) : ensureLayout(stored, input)
  const clusters: SceneCluster[] = layoutClusters.map((c) => {
    const f = folders.find((x) => x.id === c.id)
    if (box && c.id === box.id) return { id: c.id, parent: null, name: box.name, hue: 285, count: counts.get(c.id) ?? 0, depth: 0 }
    return { id: c.id, parent: c.parent, name: f?.name ?? 'Unsorted', hue: f?.hue ?? 285, shape: f?.shape, count: counts.get(c.id) ?? 0, depth: c.depth }
  })
  const tasks: SceneTask[] = items.map(({ t, key, cluster }) => {
    const due = dueInfo(t)
    return {
      id: key,
      taskId: t.id,
      cluster,
      title: t.title,
      imageUrl: t.image ?? null,
      hue: bubbleHue(t, folders, scope),
      extras: groupLook(t, folders, scope).extras.map((f) => f.hue),
      done: isDoneNow(t),
      due: due ? dueLine(due) : null,
      dueTone: due?.tone,
      urgency: effectiveUrgency(t),
      progress: hasProgress(t.kind) ? progressOf(t) : undefined,
      tally: countOf(t),
      tallyPlus: !!t.tally && t.tally.done < t.tally.total,
      marks: marksOf(t),
    }
  })
  return { clusters, tasks, layout }
}

/** Whether two layouts say the same (so a layout is only stored when it changed). */
export const sameLayout = (a: SpatialLayoutData, b: SpatialLayoutData): boolean => a === b || JSON.stringify(a) === JSON.stringify(b)
