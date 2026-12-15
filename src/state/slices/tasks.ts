import { copyTitle, freshCopy } from '../../core/duplicate'
import { rollLists } from '../../core/repeatReset'
import { addDays, fromISO, today } from '../../core/dates'
import { achievementEvent } from '../../achievements/events'
import { descendantIds, pathOf } from '../../core/folders'
import { detectContactIntent, matchPerson } from '../../core/people'
import { hasProgress, patchForStage, percentForStage, percentOfCount, percentsFor, planRank, stageForPercent, stageIndex, stagesForTask, stagesOf, topRank } from '../../core/progress'
import { goalProgress } from '../../core/goal'
import { currentOccurrence, repeatOf } from '../../core/recurrence'
import { graceToday } from '../../core/dayend'
import { isPastEvent } from '../../core/schedule'
import { hasPendingReminder, remindFromRule } from '../../core/reminders'
import { completedDateMatches, priorityDrop, rolloverDay, tagsOf, urgencyForDue } from '../../core/tasks'
import type { Task, TaskKind, TaskStatus } from '../../core/types'
import { firstOf } from '../../core/scope'
import * as sound from '../../audio/engine'
import { initial, uid } from '../defaults'
import type { SetState, GetState, TasksSlice } from '../types'

/** How long a checked-off item stays on screen to bloom away (the CSS animation is timed to this). */
const LINGER_MS = 1500
const withoutKey = <T extends Record<string, unknown>>(o: T, key: string): T => {
  const { [key]: _gone, ...rest } = o
  return rest as T
}

export const createTasksSlice = (set: SetState, get: GetState): TasksSlice => ({
      tasks: initial.tasks,

      addTask: (p) => {
        const { scope, folders } = get()
        const id = uid()
        const folderIds = p.folderIds ?? (firstOf(scope, 'folder') ? [firstOf(scope, 'folder')!.id] : [])
        const personIds = p.personIds ?? (firstOf(scope, 'person') ? [firstOf(scope, 'person')!.id] : [])
        const due = p.due ?? null
        const day = p.day ?? firstOf(scope, 'day')?.date ?? null
        const task: Task = {
          id,
          notes: '',
          kind: 'task' as TaskKind,
          items: [],
          listStyle: 'check' as const,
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
          urgency: urgencyForDue(0.3, due),
          x: 0.5,
          y: 0.5,
          start: null,
          due,
          day,
          rollover: true,
          days: null,
          folderIds,
          personIds,
          createdAt: Date.now(),
          completedAt: null,
          ...p,
        }
        task.folderIds = task.folderIds.filter((f) => folders.some((x) => x.id === f))
        set((s) => ({ tasks: [...s.tasks, task] }))
        if (!task.draft) get().checkContact(id)
        return id
      },
      duplicateTask: (id) => {
        const t = get().tasks.find((x) => x.id === id)
        if (!t) return null
        const copy: Task = { ...t, ...freshCopy(t), id: uid(), title: copyTitle(t.title, get().tasks), x: Math.min(0.95, t.x + 0.04), y: Math.min(0.95, t.y + 0.04) }
        set((s) => ({ tasks: [...s.tasks, copy] }))
        return copy.id
      },
      updateTask: (id, patch) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== id) return t
            const next = { ...t, ...patch }
            // a "day before" reminder follows its date when the date (or time) moves
            if (next.remindBefore != null && ('day' in patch || 'due' in patch || 'time' in patch)) {
              next.remindAt = remindFromRule(next, next.remindBefore)
              next.reminded = false
            }
            // and the deadline's own reminder follows the deadline
            if (next.dueRemindBefore != null && ('due' in patch || 'dueTime' in patch)) {
              next.dueRemindAt = remindFromRule(next, next.dueRemindBefore, Date.now(), 'due')
              next.dueReminded = false
            }
            // (a date or a time never changes what kind of item this is: that is only changed by choosing it)
            return next
          }),
        })),
      deleteTask: (id) => {
        if (get().removing[id]) return
        sound.pop()
        set((s) => ({ removing: { ...s.removing, [id]: true } }))
        window.setTimeout(() => {
          set((s) => {
            const { [id]: _gone, ...removing } = s.removing
            return {
              removing,
              tasks: s.tasks.filter((t) => t.id !== id),
              selectedId: s.selectedId === id ? null : s.selectedId,
            }
          })
        }, 420)
        // the panel closes right away, the bubble pops on its own
        if (get().selectedId === id) set({ selectedId: null })
      },
      toggleDone: (id) => {
        const t = get().tasks.find((x) => x.id === id)
        if (!t) return
        const gp = goalProgress(t)
        if (gp) {
          // a goal: each tick is one more time today (a date can be in the log more than once); once it is met, the next tick takes the latest one back
          const p = gp
          const inside = t.log.filter((d) => d >= p.from && d <= p.to)
          if (!gp.met) sound.bloom()
          else sound.undone()
          set((s) => ({
            tasks: s.tasks.map((x) => {
              if (x.id !== id) return x
              if (!gp.met) return { ...x, log: [...x.log, today()].sort() }
              const last = inside[inside.length - 1]
              const at = x.log.lastIndexOf(last)
              return { ...x, log: x.log.filter((_, i) => i !== at) }
            }),
          }))
          return
        }
        if (repeatOf(t)) {
          // a repeating task is ticked for its current occurrence (today's, or the next one), never finished
          const day = currentOccurrence(t, today()) ?? today()
          const had = t.log.includes(day)
          if (!had) sound.bloom()
          else sound.undone()
          set((s) => ({ tasks: s.tasks.map((x) => (x.id === id ? { ...x, log: had ? x.log.filter((d) => d !== day) : [...x.log, day].sort() } : x)) }))
          return
        }
        get().setStatus(id, t.status === 'done' ? 'todo' : 'done')
      },
      completeTask: (id) => {
        const t = get().tasks.find((x) => x.id === id)
        if (!t) return
        const gp = goalProgress(t)
        const done = gp ? gp.met : repeatOf(t) ? t.log.includes(currentOccurrence(t, today()) ?? today()) : t.status === 'done'
        if (!done) get().toggleDone(id)
      },
      setStatus: (id, status, quiet = false) => {
        const t = get().tasks.find((x) => x.id === id)
        if (!t) return
        const n = stagesForTask(t, get().folders).length
        get().moveToStage(id, status === 'done' ? n - 1 : status === 'doing' ? Math.min(1, n - 2) : 0, undefined, false, quiet)
      },
      setStage: (id, stageId, stages) => {
        const t = get().tasks.find((x) => x.id === id)
        if (!t) return
        const list = stages ?? stagesForTask(t, get().folders)
        const i = list.findIndex((st) => st.id === stageId)
        if (i >= 0) get().moveToStage(id, i, list)
      },
      moveToStage: (id, i, given, keepProgress = false, quiet = false) => {
        const t = get().tasks.find((x) => x.id === id)
        if (!t) return
        const stages = given ?? stagesForTask(t, get().folders)
        const to = patchForStage(stages, i)
        // moving between columns sets how far along it is, to that column's break point (a count follows, if there is one)
        const percents = percentsFor(stages.length, (get().folders.find((f) => f.stages === stages) ?? get().folders.find((f) => f.id === t.folderIds[0]))?.stagePercents)
        const at = percentForStage(i, percents)
        const withProgress: Partial<Task> = !keepProgress && hasProgress(t.kind) ? { progress: at, ...(t.tally ? { tally: { ...t.tally, done: Math.round((t.tally.total * at) / 100) } } : {}) } : {}
        if (stageIndex(t, stages) === Math.max(0, Math.min(stages.length - 1, i)) && t.status === to.status && t.stage === to.stage) {
          if (Object.keys(withProgress).length && (t.progress ?? null) !== at) get().updateTask(id, withProgress)
          return
        }
        if (t.status === 'done' && to.status !== 'done') {
          if (!quiet) sound.undone()
          set((s) => ({ lingering: withoutKey(s.lingering, id) }))
        }
        if (to.status === 'done' && t.status !== 'done' && !quiet) {
          sound.bloom()
          // keep it on screen long enough to bloom, then it fades out
          set((s) => ({ lingering: { ...s.lingering, [id]: true } }))
          get().settleLingering(id)
        }
        get().updateTask(id, { ...to, ...withProgress, completedAt: to.status === 'done' ? (t.completedAt ?? Date.now()) : null, archived: false })
      },
      settleLingering: (id) => {
        window.setTimeout(() => {
          // (undone in the meantime: nothing to end. Details still open: the row stays, and this runs again when they close.)
          if (!get().lingering[id] || get().selectedId === id) return
          set((s) => ({ lingering: withoutKey(s.lingering, id) }))
        }, LINGER_MS)
      },
      setProgress: (id, pct) => {
        const t = get().tasks.find((x) => x.id === id)
        if (!t || !hasProgress(t.kind)) return
        const p = Math.max(0, Math.min(100, Math.round(pct)))
        get().updateTask(id, { progress: p, ...(t.tally ? { tally: { ...t.tally, done: Math.round((t.tally.total * p) / 100) } } : {}) })
        // and it belongs in the column that percent reaches
        const stages = stagesForTask(t, get().folders)
        const percents = percentsFor(stages.length, get().folders.find((f) => f.id === t.folderIds[0])?.stagePercents)
        const to = stageForPercent(p, percents)
        if (stageIndex({ stage: t.stage, status: t.status }, stages) !== to) get().moveToStage(id, to, stages, true)
      },
      setTally: (id, tally) => {
        const t = get().tasks.find((x) => x.id === id)
        if (!t || !hasProgress(t.kind)) return
        if (!tally) return get().updateTask(id, { tally: null })
        const total = Math.max(0, Math.round(tally.total))
        const done = Math.max(0, Math.min(total, Math.round(tally.done)))
        get().updateTask(id, { tally: { done, total } })
        if (total > 0) get().setProgress(id, percentOfCount(done, total))
      },
      addToFolder: (taskId, folderId) => {
        const t = get().tasks.find((x) => x.id === taskId)
        if (!t || t.folderIds.includes(folderId)) return
        get().updateTask(taskId, { folderIds: [...t.folderIds, folderId], tagOrder: [...tagsOf(t).map((x) => x.id), folderId] })
      },
      removeFromFolder: (taskId, folderId) => {
        const t = get().tasks.find((x) => x.id === taskId)
        if (!t) return
        get().updateTask(taskId, { folderIds: t.folderIds.filter((f) => f !== folderId), tagOrder: tagsOf(t).map((x) => x.id).filter((x) => x !== folderId) })
      },
      addPerson: (taskId, personId) => {
        const t = get().tasks.find((x) => x.id === taskId)
        if (!t || t.personIds.includes(personId)) return
        get().updateTask(taskId, { personIds: [...t.personIds, personId], tagOrder: [...tagsOf(t).map((x) => x.id), personId] })
      },
      removePerson: (taskId, personId) => {
        const t = get().tasks.find((x) => x.id === taskId)
        if (!t) return
        get().updateTask(taskId, { personIds: t.personIds.filter((p) => p !== personId), tagOrder: tagsOf(t).map((x) => x.id).filter((x) => x !== personId) })
      },
      setDue: (taskId, due, dueTime) => {
        const t = get().tasks.find((x) => x.id === taskId)
        if (!t) return
        const time = due ? (dueTime === undefined ? (t.dueTime ?? null) : dueTime) : null
        const patch: Partial<Task> = { due, dueTime: time, urgency: urgencyForDue(t.urgency, due) }
        if (due && t.start && t.start > due) patch.start = due
        get().updateTask(taskId, patch)
        // A due date brings a reminder with it (unless this item has had one before, or the person has turned that off): with a time, an hour
        // before; without, the morning of. It shows like any other reminder, so it can be changed or taken away, and stays gone once it has been.
        if (due && get().settings.autoRemind && t.kind !== 'idea' && t.dueRemindBefore === undefined && (t.dueRemindAt ?? null) === null) {
          const now = Date.now()
          if (time) {
            const [h, m] = time.split(':').map(Number)
            const d = fromISO(due)
            d.setHours(h, m, 0, 0)
            const at = d.getTime() - 60 * 60_000
            if (at > now) get().setReminder(taskId, at, null, 'due')
          } else {
            const at = remindFromRule({ day: null, due, time: null }, 0, now, 'due')
            if (at) get().setReminder(taskId, at, 0, 'due')
          }
        }
      },

      setDay: (taskId, day) => get().updateTask(taskId, { day }),
      rollover: () => {
        const now = today()
        const snapshot = get()
        // Only events, only when asked for, and only once: a task is never finished for you (it may still be needed after its date, a night owl's
        // "tomorrow" is the same day), and an event someone re-opens stays open.
        if (snapshot.settings.autoCompleteEvents) {
          for (const t of snapshot.tasks) {
            if (t.kind !== 'event' || t.status === 'done' || t.draft || t.autoCompleted || repeatOf(t) || hasPendingReminder(t, Date.now())) continue
            // (and its day is over for the person: a late-night event is not finished while they are still up)
            if (isPastEvent(t) && t.day! < graceToday()) {
              get().setStatus(t.id, 'done', true)
              get().updateTask(t.id, { autoCompleted: true })
            }
          }
        }
        const moves = new Map<string, string>()
        for (const t of get().tasks) {
          const to = rolloverDay(t, now)
          if (to && to !== t.day) moves.set(t.id, to)
        }
        if (moves.size) {
          set((s) => ({ tasks: s.tasks.map((t) => (moves.has(t.id) ? { ...t, day: moves.get(t.id)! } : t)) }))
          get().showToast(`Carried ${moves.size} unfinished ${moves.size === 1 ? 'task' : 'tasks'} forward`)
        }
      },
      moveMembership: (taskId, from, to) => {
        const t = get().tasks.find((x) => x.id === taskId)
        if (!t || from === to) return
        const swap = (list: string[]) => [...new Set(list.map((x) => (x === from ? to : x)))]
        get().updateTask(taskId, { folderIds: swap(t.folderIds), tagOrder: swap(tagsOf(t).map((x) => x.id)) })
      },
      assignToGroup: (taskId, mode, key) => {
        const s = get()
        const t = s.tasks.find((x) => x.id === taskId)
        if (!t) return
        if (mode === 'kind') s.updateTask(taskId, { kind: key as TaskKind })
        else if (mode === 'person') {
          const rest = t.personIds.slice(1).filter((p) => p !== key)
          s.updateTask(taskId, { personIds: key === 'none' ? rest : [key, ...rest] })
        } else if (mode === 'folder') {
          const oldRoot = t.folderIds[0] ? pathOf(s.folders, t.folderIds[0])[0] : undefined
          const drop = oldRoot ? descendantIds(s.folders, oldRoot.id) : new Set<string>()
          const keep = t.folderIds.filter((f) => !drop.has(f) && f !== key)
          s.updateTask(taskId, { folderIds: key === 'none' ? keep : [key, ...keep] })
        } else if (mode === 'due') {
          const now = today()
          if (key === 'today') s.setDue(taskId, now)
          else if (key === 'week') s.setDue(taskId, addDays(now, 3))
          else if (key === 'later') s.setDue(taskId, addDays(now, 14))
          else if (key === 'someday') s.updateTask(taskId, { due: null, day: null })
          else return
        }
        sound.plink()
      },
      setReminder: (id, at, before = null, which = 'do') =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id !== id ? t : which === 'due' ? { ...t, dueRemindAt: at, dueReminded: false, dueRemindBefore: at === null ? null : before } : { ...t, remindAt: at, reminded: false, remindBefore: at === null ? null : before },
          ),
        })),
      discardDraft: (id) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id || !t.draft) })),
      // Retention archives old completions out of active views; it never destroys their history.
      rollRepeats: () => {
        const changes = rollLists(get().tasks, today())
        if (!changes.size) return
        set((s) => ({ tasks: s.tasks.map((t) => { const { restart: _r, ...c } = changes.get(t.id) ?? {}; return changes.has(t.id) ? { ...t, ...c } : t }) }))
        // a count ("3 times") begins again at 0, which also takes its progress and column back to the start
        for (const [id, c] of changes) if (c.restart) get().setProgress(id, 0)
      },
      pruneCompleted: () => set((s) => {
        const durations = { hour: 60 * 60_000, day: 24 * 60 * 60_000, week: 7 * 24 * 60 * 60_000 } as const
        const retention = s.settings.completedRetention
        if (retention === 'never') return s
        const cutoff = Date.now() - durations[retention]
        let changed = false
        const tasks = s.tasks.map((t) => {
          if (t.status !== 'done' || t.completedAt == null || t.completedAt > cutoff || t.archived) return t
          changed = true
          return { ...t, archived: true }
        })
        return changed ? { tasks } : s
      }),
      clearCompleted: (filter) => set((s) => {
        const removed = new Set(s.tasks.filter((t) => t.status === 'done' && completedDateMatches(t, filter)).map((t) => t.id))
        const lingering = Object.fromEntries(Object.entries(s.lingering).filter(([id]) => !removed.has(id)))
        const removing = Object.fromEntries(Object.entries(s.removing).filter(([id]) => !removed.has(id)))
        return {
          tasks: s.tasks.filter((t) => !removed.has(t.id)),
          lingering,
          removing,
          selectedId: s.selectedId && removed.has(s.selectedId) ? null : s.selectedId,
        }
      }),

      checkContact: (taskId) => {
        const { tasks, people, contactPrompt } = get()
        const t = tasks.find((x) => x.id === taskId)
        if (!t || t.contactDeclined || t.personIds.length || contactPrompt) return
        const intent = detectContactIntent(`${t.title}`)
        if (!intent) return
        const known = matchPerson(people, intent.name)
        if (known) get().addPerson(taskId, known.id)
        else set({ contactPrompt: { taskId, name: intent.name, verb: intent.verb } })
      },
      resolveContact: (personId) => {
        const prompt = get().contactPrompt
        if (!prompt) return
        if (personId) get().addPerson(prompt.taskId, personId)
        else get().updateTask(prompt.taskId, { contactDeclined: true })
        set({ contactPrompt: null })
      },

      applyRanks: (ranks) => set((s) => ({ tasks: s.tasks.map((t) => (t.id in ranks ? { ...t, rank: ranks[t.id] } : t)) })),
      dropTask: (taskId, target, hint) => {
        const [kind, ...rest] = target.split(':')
        const value = rest.join(':')
        const s = get()
        const t = s.tasks.find((x) => x.id === taskId)
        if (!t) return false
        switch (kind) {
          case 'folder':
            if (!s.folders.some((f) => f.id === value)) return false
            s.addToFolder(taskId, value)
            sound.plink()
            achievementEvent('movedToGroup')
            return true
          case 'person':
            if (!s.people.some((p) => p.id === value)) return false
            s.addPerson(taskId, value)
            sound.plink()
            return true
          case 'day':
            s.setDay(taskId, value)
            sound.plink()
            return true
          case 'inbox':
            s.updateTask(taskId, { due: null, day: null, start: null, folderIds: [], personIds: [] })
            sound.plink()
            return true
          case 'status':
            s.setStatus(taskId, value as TaskStatus)
            return true
          case 'list': {
            // dropped in the list view: where it lands among the others, as the new order (the list then follows "My order")
            if (!hint) return false
            // let go in the slot it came from: nothing moves, and the sort is left as it was
            if (hint.own !== undefined && hint.own === hint.index) return true
            // sorted by priority (or importance): the drop sets how important it is, so it sorts where it was put (see priorityDrop)
            const key = s.settings.sortKey
            if (key === 'flow' || key === 'importance') {
              const others = hint.ids.map((id) => s.tasks.find((x) => x.id === id)).filter((x): x is Task => !!x && x.id !== taskId)
              const plan = priorityDrop(others, Math.max(0, Math.min(others.length, hint.index)), t, key)
              if (!plan) return false
              set((st) => ({ tasks: st.tasks.map((x) => (x.id === taskId ? { ...x, importance: plan.importance, ...(plan.urgency !== undefined ? { urgency: plan.urgency } : {}), tie: plan.ties[x.id] ?? x.tie } : x.id in plan.ties ? { ...x, tie: plan.ties[x.id] } : x)) }))
              achievementEvent('reordered')
              get().showToast(plan.urgency !== undefined ? `Importance is now ${Math.round(plan.importance * 100)}% and urgency ${Math.round(plan.urgency * 100)}%.` : `Importance is now ${Math.round(plan.importance * 100)}%.`)
              return true
            }
            // sorted by size: the drop sets the size, to that of the item just above where it landed (or just below, at the very top)
            if (key === 'size') {
              const others = hint.ids.map((id) => s.tasks.find((x) => x.id === id)).filter((x): x is Task => !!x && x.id !== taskId)
              const at = Math.max(0, Math.min(others.length, hint.index))
              const near = others[at - 1] ?? others[at]
              const size = near ? (near.size ?? null) : t.size ?? null
              s.updateTask(taskId, { size })
              achievementEvent('reordered')
              get().showToast(size ? `Size is now ${size}.` : 'Size cleared.')
              return true
            }
            const order = hint.ids.filter((id) => id !== taskId)
            const at = Math.max(0, Math.min(order.length, hint.index))
            const merged = [...order.slice(0, at), taskId, ...order.slice(at)]
            get().applyRanks(Object.fromEntries(merged.map((id, i) => [id, i * 1024])))
            get().setSetting('sortKey', 'manual')
            get().setSetting('sortDesc', false)
            achievementEvent('reordered')
            return true
          }
          case 'stage': {
            // stage:<group id or ->:<stage id>: the columns of the Progress view it was dropped in
            const [fid, ...sid] = value.split(':')
            const folder = fid === '-' ? null : s.folders.find((f) => f.id === fid)
            const stages = stagesOf(folder)
            const stageId = sid.join(':')
            s.setStage(taskId, stageId, stages)
            // where it lands in the column: the spot it was dropped on, or at the top
            const now = get().tasks
            let plan: { rank: number; patches: Record<string, number> }
            if (hint) {
              const col = hint.ids.map((id) => now.find((x) => x.id === id)).filter((x): x is Task => !!x && x.id !== taskId)
              plan = planRank(col, hint.index)
            } else {
              const i = stages.findIndex((st) => st.id === stageId)
              plan = { rank: topRank(now.filter((x) => x.id !== taskId && stageIndex(x, stages) === i)), patches: {} }
            }
            get().applyRanks({ ...plan.patches, [taskId]: plan.rank })
            return true
          }
          default:
            return false
        }
      },
})
