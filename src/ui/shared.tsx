import { keep, readKept } from './keptText'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { TagSuggestions, type TagSuggestion } from './TagSuggest'
import { tint } from '../core/color'
import { Flower } from './Flower'
import { bubbleHue } from './pond/hue'
import { today } from '../core/dates'
import { currentOccurrence, isDoneNow, repeatOf } from '../core/recurrence'
import { dueInfo, DUE_TONE_CLASS } from '../core/rowModel'
import { isOverdue } from '../core/tasks'
import { isPastEvent } from '../core/schedule'
import type { Task, TaskStatus } from '../core/types'
import { useStore } from '../state/store'
import { useBoardSlot } from './boardSlot'
import { useDnd, usePointerDrag } from './dnd'
import { IconBell, IconCalendar, IconCheck, IconCheckHint, IconLink, IconPerson, IconPin, IconRepeat, KindIcon } from './icons'
import { countOf, hasProgress, progressOf } from '../core/progress'
import { habitStreak } from '../core/tasks'
import { isLink, mapsUrl } from '../core/place'
import { checkVars, useGroupLook, useTaskHue } from './taskColor'
import * as sound from '../audio/engine'
import { lineMeasure, SlideZone } from './progressSlide'
import { ExampleHint, useExampleIndex } from './ExampleHint'

/** `label` names a whole column; `one` names a single item's stage. */
export const STATUSES: { id: TaskStatus; label: string; one: string; hint: string }[] = [
  { id: 'todo', label: 'Not started', one: 'Not started', hint: 'Waiting to be started' },
  { id: 'doing', label: 'In progress', one: 'In progress', hint: 'In motion' },
  { id: 'done', label: 'Completed', one: 'Completed', hint: 'Finished' },
]

/** The app-wide way to show "how many": the digits alone, in a small bubble (0 included). */
export function CountBubble({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span className={`inline-grid h-[1.3rem] min-w-[1.3rem] shrink-0 place-items-center rounded-full bg-white/65 px-1.5 text-[0.68rem] font-medium tabular-nums leading-none text-ink-soft shadow-[inset_0_0_0_1px_rgba(255,255,255,0.7)] ${className}`}>
      {n}
    </span>
  )
}

/** A count in the menu: plain digits, not a bubble (a bubble looks like a button). */
export function CountText({ n, className = '' }: { n: number; className?: string }) {
  return <span className={`shrink-0 text-[0.72rem] tabular-nums leading-none text-ink-faint ${className}`}>{n}</span>
}

export const KINDS = [
  { id: 'task', label: 'Task', hint: 'Something to get done.' },
  { id: 'event', label: 'Event', hint: 'Happens at a set time or place.' },
  { id: 'list', label: 'List', hint: 'Things to check off, like groceries.' },
  { id: 'idea', label: 'Idea', hint: 'A passing thought, link or scribble to keep for later. No dates, no fuss.' },
] as const

/** One or two light italic lines saying what the chosen type is for (always room for two, so the box never changes size as the type does). */
export function KindHint({ kind, className = '' }: { kind: string; className?: string }) {
  const hint = KINDS.find((k) => k.id === kind)?.hint
  return hint ? <p className={`min-h-8 text-xs font-light italic leading-4 text-ink-soft/80 ${className}`}>{hint}</p> : null
}


/**
 * The count on an item that counts something, always the last thing before the edge: "done/total" (the done number a little larger and
 * bold), and for an item count a round + to add one (shown from the first, at 0). A checklist's entries and the times of a counted repeat
 * show the same count without the plus: those are ticked off where they are. Shared by bubbles, rows and cards.
 */
export function TallyIncrement({ task, compact = false }: { task: Task; compact?: boolean }) {
  const setTally = useStore((s) => s.setTally)
  const countRef = useRef<HTMLSpanElement>(null)
  const count = countOf(task)
  if (!count || task.status === 'done') return null
  const plus = !!task.tally && task.tally.done < task.tally.total
  return (
    <span className="pointer-events-auto inline-flex shrink-0 items-center gap-1">
      <span
        ref={countRef}
        aria-label={`${count.done} of ${count.total} completed`}
        className={`relative top-px tabular-nums leading-none text-ink-soft ${compact ? 'text-[0.68rem]' : 'text-xs'}`}
      ><b className="text-[1.15em] font-bold">{count.done}</b>/{count.total}</span>
      {plus && (
        <button
          type="button"
          aria-label={`Increment count: ${count.done} of ${count.total}`}
          title={`Add one (${count.done} of ${count.total})`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            countRef.current?.animate(
              [{ transform: 'translateY(0)' }, { transform: 'translateY(-5px)' }, { transform: 'translateY(0)' }],
              { duration: 300, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
            )
            setTally(task.id, { ...task.tally!, done: task.tally!.done + 1 })
            sound.tickDone()
          }}
          className={`pointer-events-auto grid shrink-0 place-items-center rounded-full border border-white/80 bg-lilac-600 p-0 font-semibold leading-none text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-700 active:scale-95 ${compact ? 'h-5 w-5' : 'h-7 w-7'}`}
        ><svg aria-hidden viewBox="0 0 10 10" className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 1v8M1 5h8" /></svg></button>
      )}
    </span>
  )
}

export function DoneButton({ task, size = 22 }: { task: Task; size?: number }) {
  const hue = useTaskHue(task)
  const toggle = useStore((s) => s.toggleDone)
  const occ = repeatOf(task) ? (currentOccurrence(task, today()) ?? today()) : null
  const done = isDoneNow(task)
  return (
    <button
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        toggle(task.id)
      }}
      style={{ width: size, height: size, ...checkVars(hue) }}
      className={`well-circle group/check grid shrink-0 place-items-center rounded-full ${done ? 'is-on text-white' : 'text-[color:var(--chk-ring,var(--color-lilac-400))] hover:text-[color:var(--chk-ring,var(--color-lilac-400))]'}`}
      aria-label={occ ? (done ? 'Undo this one' : 'Completed this one') : done ? 'Mark not completed' : 'Mark completed'}
      aria-pressed={done}
    >
      {done ? (
        <IconCheck size={size * 0.62} />
      ) : (
        // a faint dotted check as a hint; pointing at it firms it up
        <span className="relative grid place-items-center">
          <span className="opacity-55 transition-opacity group-hover/check:opacity-0">
            <IconCheckHint size={size * 0.62} />
          </span>
          <span className="absolute opacity-0 transition-opacity group-hover/check:opacity-70">
            <IconCheck size={size * 0.62} />
          </span>
        </span>
      )}
    </button>
  )
}

export function FolderChips({ task, max = 3 }: { task: Task; max?: number }) {
  const folders = useStore((s) => s.folders)
  const mine = task.folderIds.map((id) => folders.find((f) => f.id === id)).filter(Boolean)
  if (!mine.length) return null
  return (
    <>
      {mine.slice(0, max).map((f) => (
        <span key={f!.id} title={f!.name} className="inline-flex items-center">
          {/* the name while there is room (see FitChips), the group's own flower when there is not */}
          <span
            className="fit-full chip border"
            style={{ background: `${tint(f!.hue, 70, 88, .85)}`, color: `${tint(f!.hue, 35, 32)}`, borderColor: tint(f!.hue, 50, 66, 0.7) }}
          >
            <span className="chip-t">{f!.name}</span>
          </span>
          <span className="fit-icon hidden items-center" aria-label={f!.name} role="img">
            <Flower hue={f!.hue} shape={f!.shape} size={15} />
          </span>
        </span>
      ))}
      {mine.length > max && <span className="text-[0.7rem] text-ink-faint">+{mine.length - max}</span>}
    </>
  )
}

/**
 * The little extras an item can carry, as small chips in the same family as the date chip (a 1px border, a soft tint): a reminder, a
 * repeat with its streak, how far along it is, a checklist count, who it is given to. (A picture is its own thumbnail, not a chip.) Only what is set is shown, at most
 * `max` of them, the rest as "+N". Place and group have their own chips.
 */
export function ItemBadges({ task, max = 3, progress = true, marks = false }: { task: Task; max?: number; /** Show progress as a chip (a view that draws it as a bar leaves it out). */ progress?: boolean; /** Only marks, no words or numbers (a narrow card): the repeat has no streak, the person no name. */ marks?: boolean }) {
  const people = useStore((s) => s.people)
  const out: { key: string; label: string; node: React.ReactNode; tag?: boolean }[] = []
  if ((task.remindAt !== null && !task.reminded) || (task.dueRemindAt != null && !task.dueReminded) || (task.alerts?.length ?? 0) > 0) out.push({ key: 'bell', label: 'Reminder set', node: <IconBell size={11} /> })
  const streak = habitStreak(task)
  if (task.repeat)
    out.push({ key: 'repeat', label: streak > 0 ? `Repeats, ${streak} in a row` : 'Repeats', node: <><IconRepeat size={11} />{!marks && streak > 0 && <span className="chip-t tabular-nums">{streak}</span>}</> })
  // (a count, of items or of a checklist's entries, is not a chip: it sits at the far end, see TallyIncrement)
  if (progress && hasProgress(task.kind) && task.status !== 'done' && progressOf(task) > 0 && !countOf(task)) out.push({ key: 'progress', label: `${progressOf(task)}% done`, node: <span className="chip-t tabular-nums">{progressOf(task)}%</span> })
  const who = people.find((p) => task.personIds.includes(p.id))
  if (who) out.push({ key: 'person', label: `With ${who.name}`, node: <><IconPerson size={11} />{!marks && <span className="fit-pname chip-t chip-clip max-w-[5rem]">{who.name.split(' ')[0]}</span>}</>, tag: true })
  if (!out.length) return null
  const shown = out.slice(0, max)
  return (
    <>
      {shown.map((b) => (
        <span key={b.key} title={b.label} role="img" aria-label={b.label} className={`chip border border-ink-faint/40 bg-white/55 text-ink-soft ${b.tag ? 'fit-tag' : ''}`}>
          {b.node}
        </span>
      ))}
      {out.length > max && <span className="text-[0.7rem] text-ink-faint">+{out.length - max}</span>}
    </>
  )
}

/**
 * How far along an item is, as a thin bar in the item's own colour (inside a `.tint` row, which sets the colour). Always there (empty at
 * 0%), not when done. It is also a mini slider: see `SlideZone` for how deliberate that has to be.
 */
export function ItemProgress({ task, className = '', labelled = false }: { task: Task; className?: string; labelled?: boolean }) {
  const bar = useRef<HTMLSpanElement>(null)
  const [sliding, setSliding] = useState<number | null>(null)
  if (!hasProgress(task.kind) || isDoneNow(task)) return null
  const pct = progressOf(task)
  return (
    <span className={`${className.includes('absolute') ? '' : 'relative'} block ${labelled ? 'h-1.5' : 'h-1'} min-w-[4rem] ${className}`}>
      <span ref={bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Progress" title={`${pct}% done`} className={`block h-full overflow-hidden rounded-full border bg-white/60 transition-[height] ${sliding !== null ? 'scale-y-150' : ''}`} style={{ borderColor: 'hsla(var(--h, 285), calc(50% * var(--s, 1)), 66%, 0.55)' }}>
        <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: 'hsl(var(--h, 285), calc(58% * var(--s, 1)), 60%)' }} />
      </span>
      {sliding !== null && <span aria-hidden className="pointer-events-none absolute -top-4 text-[0.65rem] font-semibold tabular-nums text-lilac-700" style={{ left: `${Math.max(0, Math.min(88, sliding))}%` }}>{sliding}%</span>}
      <SlideZone task={task} measure={() => lineMeasure(bar.current)} onSliding={setSliding} className="absolute inset-x-0 -inset-y-2 z-10 cursor-ew-resize [@media(pointer:coarse)]:-inset-y-4" />
    </span>
  )
}

/** A small button next to the place that opens it: a map for a place, the page itself for a link. */
export function OpenPlace({ place }: { place: string }) {
  if (!place.trim()) return null
  const link = isLink(place)
  return (
    <a
      href={mapsUrl(place)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={link ? 'Open the link' : 'Show on a map'}
      title={link ? 'Open the link' : 'Show on a map'}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-lilac-100 text-lilac-600 transition hover:bg-lilac-200"
    >
      {link ? <IconLink size={15} /> : <IconPin size={15} />}
    </a>
  )
}

/** A line between two items, in the colour of the drop marker in the sidebar: where the carried item would land. */
export function SlotLine({ at }: { at: 'top' | 'bottom' }) {
  return (
    <div
      aria-hidden
      data-slot-line
      className={`pointer-events-none absolute inset-x-0 z-10 h-[0.22rem] rounded-full bg-lilac-500 shadow-[0_0_8px_rgb(var(--lr-500)/0.55)] ${at === 'top' ? '-top-[0.31rem]' : '-bottom-[0.31rem]'}`}
    />
  )
}

/** Where the item is, as a small chip with a pin (nothing when it has no place). */
/** The small bare marks a time-based view (calendar, schedule, timeline) can afford on an item: that it repeats and has a reminder, and optionally its type. */
export function ItemMarks({ task, size = 11, kind = false }: { task: Task; size?: number; kind?: boolean }) {
  const bell = (task.remindAt !== null && !task.reminded) || (task.dueRemindAt != null && !task.dueReminded) || (task.alerts?.length ?? 0) > 0
  if (!task.repeat && !bell && !kind) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 opacity-70">
      {task.repeat && <span role="img" aria-label="Repeats" title="Repeats"><IconRepeat size={size} /></span>}
      {bell && <span role="img" aria-label="Reminder set" title="Reminder set"><IconBell size={size} /></span>}
      {kind && <span title={task.kind} aria-hidden><KindIcon kind={task.kind} size={size} /></span>}
    </span>
  )
}

export function PlaceChip({ task, marks = false }: { task: Task; /** Just the pin (a narrow card). */ marks?: boolean }) {
  if (!task.place.trim()) return null
  return (
    <span title={task.place} className={`chip max-w-[10rem] border border-ink-faint/40 bg-white/55 text-ink-soft ${marks ? 'fit-tag' : ''}`}>
      <IconPin size={11} />
      {!marks && <span className="fit-place chip-t chip-clip">{task.place}</span>}
    </span>
  )
}

/**
 * A line of chips that gives up words before it gives up room: with space they carry their names; as it runs out the groups become just
 * their flower, then the person just their mark, then the place just its pin (see `.fit-*` in index.css). It measures itself, so it
 * follows the width of the card and what is on it.
 */
export function FitChips({ children, className = '', lift = false, start = 0, max = 3 }: { children: React.ReactNode; className?: string; /** Part of what a lifted row leaves behind (see `data-lift-extra`). */ lift?: boolean; /** The least it gives up (a narrow card starts with names already gone). */ start?: number; /** The most it gives up: 3 keeps everything as marks, 5 also drops the group dots and then the place and person marks. */ max?: number }) {
  const el = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const box = el.current
    if (!box) return
    const fit = () => {
      for (let level = start; level <= max; level++) {
        box.dataset.fit = String(level)
        if (box.scrollWidth <= box.clientWidth + 1) break
      }
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(box)
    const mo = new MutationObserver(fit)
    mo.observe(box, { childList: true, subtree: true, characterData: true })
    return () => {
      ro.disconnect()
      mo.disconnect()
    }
  }, [start, max])
  return (
    <span ref={el} data-fit={start} data-lift-extra={lift ? '' : undefined} className={className}>
      {children}
    </span>
  )
}

export function DueChip({ task, compact = false, icon = true }: { task: Task; compact?: boolean; /** The little calendar (a bubble, short of room, leaves it off). */ icon?: boolean }) {
  const d = dueInfo(task)
  const autoCompleteEvents = useStore((s) => s.settings.autoCompleteEvents)
  const past = !(autoCompleteEvents && task.kind === 'event') && !isDoneNow(task) && (isOverdue(task) || isPastEvent(task))
  if (!d) return null
  return (
    <span className={`chip ${DUE_TONE_CLASS[d.tone]}`}>
      {icon && <IconCalendar size={11} />}
      <span className="chip-t">
        {d.text}
        {d.time && <i className="ml-1 font-normal not-italic">· {d.time}</i>}
        {!compact && d.deadline && <i className="ml-1 font-normal opacity-70">· due {d.deadline}</i>}
        {past && <b className="ml-1 font-bold" title="Past date">!</b>}
      </span>
    </span>
  )
}

/** A small dot for each of an item's other groups (up to four, in the order of its tags), in the group's colour. */
export function GroupDots({ task, className = '' }: { task: Task; className?: string }) {
  const { extras } = useGroupLook(task)
  if (!extras.length) return null
  return (
    <span className={`group-dots ${className}`} aria-hidden>
      {extras.map((f) => (
        <i key={f.id} title={f.name} style={{ ['--dh' as string]: Math.max(0, f.hue), ['--ds' as string]: f.hue < 0 ? 0 : 1 }} />
      ))}
    </span>
  )
}

/** The task's group as its small flower (the group's own colour and shape); a task in no group gets a plain blossom in its type's colour. */
export function TaskFlower({ task }: { task: Task }) {
  const folders = useStore((st) => st.folders)
  // (the group being viewed, when the item is in it; otherwise the one it was given first)
  const group = useGroupLook(task).main
  return (
    <span className="relative top-px grid h-4 w-4 shrink-0 place-items-center" aria-hidden>
      <Flower hue={group ? group.hue : bubbleHue(task, folders)} shape={group?.shape ?? 'blossom'} size={16} />
    </span>
  )
}

/** Draggable task card/row used by list, board and calendar. */
export function useTaskDrag(task: Task, el: React.RefObject<HTMLElement | null>, onClick?: (e: PointerEvent) => void) {
  const select = useStore((s) => s.select)
  return usePointerDrag({
    payload: { type: 'task', id: task.id },
    label: task.title,
    lift: () => el.current,
    touchNeedsHandle: true,
    touchHold: true,
    onClick: (e) => (onClick ? onClick(e) : select(task.id)),
    onEnd: ({ target }) => {
      // dropped in a Progress column: where in it, if the column said (otherwise it goes to the top)
      const slot = useBoardSlot.getState()
      useBoardSlot.setState({ target: null, index: 0, ids: [], own: undefined })
      if (target) useStore.getState().dropTask(task.id, target, slot.target === target ? { index: slot.index, ids: slot.ids, own: slot.own } : undefined)
    },
  })
}

/** The dots of a grab handle, pressed into the surface (two columns of three); in a tinted item they take its colour. */
export function GripDots() {
  return (
    <span aria-hidden data-grip-dots className="grid grid-cols-2 gap-[3px]">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <span key={i} className="emboss-dot" />
      ))}
    </span>
  )
}

export function GripHandle({ onPointerDown, label, compact = false, always = false }: { onPointerDown: (e: React.PointerEvent, handle: boolean) => void; label?: string; compact?: boolean; /** Always showing (a row you are meant to drag), not only on hover. */ always?: boolean }) {
  return (
    <span
      data-grip
      onPointerDown={(e) => {
        e.stopPropagation()
        onPointerDown(e, true)
      }}
      className={`grid ${compact ? 'h-5 w-5' : 'h-8 w-7'} shrink-0 cursor-grab touch-none place-items-center ${always ? 'opacity-70 transition hover:opacity-100' : '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:transition [@media(hover:hover)]:group-hover:opacity-100'}`}
      title={label}
      aria-hidden
    >
      <GripDots />
    </span>
  )
}

export function Dim({ id, children }: { id: string; children: React.ReactNode }) {
  const dragging = useDnd((s) => s.drag?.payload.id === id)
  return <div className={dragging ? 'opacity-40' : ''}>{children}</div>
}

/** Inline “add a task…” input used by list and board columns. */
export function QuickAdd({
  placeholder = 'Add a task…',
  label = 'Add a task',
  onAdd,
  autoFocus,
  examples = false,
  onType,
  below,
  listActions = false,
  suggest,
  keepAs,
}: {
  placeholder?: string
  /** What this box is for, for people using a screen reader and for the typing bar on a sideways phone (the placeholder is only a hint). */
  label?: string
  onAdd: (title: string) => void
  autoFocus?: boolean
  /** Show the same cross-fading examples as the Add dialog instead of a plain placeholder. */
  examples?: boolean
  /** Told what is typed, as it is typed (to read it ahead of adding), and what to show under the box for it. */
  onType?: (text: string) => void
  below?: React.ReactNode
  /** Show explicit clear and submit controls in the List view quick-add. */
  listActions?: boolean
  /** The groups and people a #tag or @name being typed could be (Tab takes the first). */
  suggest?: (text: string) => TagSuggestion[]
  /** Keep what is typed on this device under this name until it is added, so an interruption does not lose it. */
  keepAs?: string
}) {
  const [v, setV] = useState(() => (keepAs ? readKept(keepAs) : ''))
  useEffect(() => {
    if (keepAs) keep(keepAs, v)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v])
  useEffect(() => {
    if (v) onType?.(v) // a line that came back is read like one just typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const hint = useExampleIndex(examples && !v)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (autoFocus) ref.current?.focus()
  }, [autoFocus])
  const sug = suggest ? suggest(v) : []
  const take = (text: string) => {
    setV(text)
    onType?.(text)
    ref.current?.focus()
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!v.trim()) return
        onAdd(v.trim())
        setV('')
        onType?.('')
        // stay in the box, so a run of items can be typed one after another
        ref.current?.focus()
      }}
    >
      <div className="relative">
        <input
          ref={ref}
          value={v}
          onChange={(e) => {
            setV(e.target.value)
            onType?.(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Tab' && !e.shiftKey && sug.length) {
              e.preventDefault()
              take(sug[0].text)
            }
          }}
          placeholder={examples ? '' : placeholder}
          aria-label={label}
          data-proxy-commit
          className={`well w-full rounded-2xl py-2.5 text-sm ${listActions ? (v ? "pl-4 pr-[5.5rem]" : "pl-4 pr-14") : "px-4"}`}
        />
        {examples && !v && <ExampleHint index={hint} className="left-4 right-3 text-sm" />}
        <TagSuggestions items={sug} onTake={take} />
        {listActions && (
          <div className="absolute inset-y-0 right-1.5 flex items-center gap-1">
            {v.length > 0 && (
              <button type="button" onClick={() => { setV(''); onType?.(''); ref.current?.focus() }} aria-label="Clear text" title="Clear" className="grid h-7 w-7 place-items-center rounded-full text-ink-faint transition hover:bg-white/70 hover:text-ink">
                <span aria-hidden className="text-base leading-none">×</span>
              </button>
            )}
            <button type="submit" disabled={!v.trim()} aria-label="Add item" className="grid h-8 w-8 place-items-center rounded-full bg-lilac-500 text-lg leading-none text-white shadow-sm shadow-lilac-500/25 transition hover:bg-lilac-600 disabled:cursor-default disabled:opacity-30">
              <span aria-hidden className="-translate-y-px">↵</span>
            </button>
          </div>
        )}
      </div>
      {below}
    </form>
  )
}

/** A contact's round picture: their portrait when they have one, otherwise their initial on their colour. */
export function Avatar({ person, size = 36, className = '' }: { person: Pick<import('../core/types').Person, 'name' | 'hue' | 'photo'>; size?: number; className?: string }) {
  if (person.photo) return <img src={person.photo} alt="" width={size} height={size} draggable={false} className={`shrink-0 rounded-full object-cover ${className}`} style={{ width: size, height: size }} />
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-semibold ${className}`} style={{ width: size, height: size, fontSize: size * 0.4, background: tint(person.hue, 65, 86), color: tint(person.hue, 38, 32) }} aria-hidden>
      {person.name[0]?.toUpperCase()}
    </span>
  )
}
