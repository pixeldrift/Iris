import { effectiveUrgency } from '../core/tasks'
import { hasSize, SIZES, sizeInfo, sizeOf } from '../core/size'
import type { Task } from '../core/types'
import { SegmentedToggle } from './SegmentedToggle'
import { ListEditor } from './ListEditor'
import { RecentStrip, RepeatField, ScheduleFields } from './KindFields'
import { useEffect, useRef, useState } from 'react'
import { allLinks } from '../core/people'
import { useStore } from '../state/store'
import { useExit } from './anim'
import { typingOnTouch } from './keyboard'
import { pictureFrom } from './photo'
import { keepFull } from '../sync/images'
import { MAX_ITEM_BYTES } from '../sync/diff'
import { ImageViewer } from './ImageViewer'
import { useReorderGrid } from './reorder'
import { describeRecurrence } from '../core/recurrence'
import { goalProgress, goalText } from '../core/goal'
import { fromISO, today, WEEKDAYS } from '../core/dates'
import { TagsBox, WhoBox } from './WhoBox'
import { NotesField } from './NotesField'
import { Box } from './Box'
import { askConfirm } from './dialogs'
import { NumberField } from './NumberPad'
import * as sound from '../audio/engine'
import { progressOf } from '../core/progress'
import { holdPlace, releasePlace } from './slideHold'
import { IconCalendar, IconChart, IconImage, IconCheck, IconChevron, IconClose, IconPencil, IconPin, IconPlus, IconPriority, IconRepeat, IconNote, IconTrash, IconCopy } from './icons'
import { DoneButton, KindHint, KINDS, OpenPlace, STATUSES } from './shared'
import { TagInput } from './TagInput'
import { Tip } from './Tip'

function SoftSlider({ label, shown = label, compact = false, left, right, value, onChange, actual, actualNote }: { label: string; shown?: string; compact?: boolean; left: string; right: string; value: number; onChange: (v: number) => void; actual?: number; actualNote?: string }) {
  return (
    <label className="block" title={`${label}: ${left} … ${right}`}>
      <span className="mb-0.5 block truncate text-xs font-medium text-ink-soft">{shown}</span>
      <span className="relative block">
        <input type="range" min={0} max={1} step="any" value={value} onChange={(e) => onChange(Number(e.target.value))} className="soft" aria-label={label} />
        {/* a small dot under the slider where the value really in use sits, when it is not where the slider has been left */}
        {actual !== undefined && Math.abs(actual - value) > 0.02 && (
          <span
            role="img"
            aria-label={`In use: ${Math.round(actual * 100)} percent. ${actualNote ?? ''}`}
            title={`In use: ${Math.round(actual * 100)}%${actualNote ? ` (${actualNote})` : ''}`}
            data-actual
            className="absolute bottom-[-0.15rem] z-20 grid h-3.5 w-3.5 -translate-x-1/2 place-items-center"
            style={{ left: `calc(0.55rem + (100% - 1.1rem) * ${Math.min(1, Math.max(0, actual))})` }}
          >
            <span className="block h-1.5 w-1.5 rounded-full bg-lilac-700" />
          </span>
        )}
      </span>
      {!compact && (
        <span className="-mt-1.5 flex justify-between text-[0.68rem] leading-none text-ink-faint">
          <span>{left}</span>
          <span>{right}</span>
        </span>
      )}
    </label>
  )
}

/** Where it is: a place, a room, a link (events keep theirs beside their times). */
function PlaceField({ task }: { task: Task }) {
  const update = useStore((s) => s.updateTask)
  return (
    <span className="flex items-center gap-1.5">
      <input value={task.place} aria-label="Where" onChange={(e) => update(task.id, { place: e.target.value })} placeholder="A place, a room, a link…" className="well min-w-0 flex-1 rounded-xl px-3 py-2 text-sm font-normal text-ink placeholder:text-ink-faint" />
      <OpenPlace place={task.place} />
    </span>
  )
}


/** A line that folds open: for the things most people leave alone (repeats, a separate day to work on it). */
function Twirl({ title, icon, summary, open, onToggle, children }: { title: string; icon?: React.ReactNode; summary?: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-1.5 rounded-xl px-1 py-1 text-left text-xs font-medium text-ink-soft transition hover:text-ink">
        <span className={`text-ink-faint transition-transform ${open ? 'rotate-90' : ''}`}>
          <IconChevron size={13} />
        </span>
        {icon}
        <span>{title}</span>
        {summary && !open && <span className="min-w-0 flex-1 truncate text-right font-normal text-lilac-700">{summary}</span>}
      </button>
      {open && <div className="mt-1.5 space-y-2.5 rounded-2xl bg-white/35 p-3">{children}</div>}
    </div>
  )
}


/**
 * How far along it is: a slider, or a count (12 of 20 essays, 30 of 45 chapters) with a tally counter and number boxes with a keypad.
 * A list with entries works it out from the ones ticked. Whatever sets it, the item moves to the Progress column that percent reaches,
 * and moving it to a column sets the percent.
 */
function ProgressBox({ task, onUseList }: { task: Task; onUseList: () => void }) {
  const update = useStore((s) => s.updateTask)
  const gp = goalProgress(task)
  const r = task.repeat
  // a plain daily, weekly or monthly repeat: "Count items" counts the times in each day, week or month, and starts over each one
  const per = r && !r.goal && r.interval === 1 && !r.custom && !r.nth && (r.freq === 'daily' || r.freq === 'weekly' || r.freq === 'monthly') && !(r.freq === 'weekly' && (r.byDay?.length ?? 0) > 1) ? (r.freq === 'daily' ? 'day' : r.freq === 'weekly' ? 'week' : 'month') : null
  const setProgress = useStore((s) => s.setProgress)
  const setTally = useStore((s) => s.setTally)
  const pct = progressOf(task)
  const fromList = task.kind === 'list' && task.listStyle === 'check' && task.items.length > 0
  const t = task.tally
  const setStatus = useStore((s) => s.setStatus)
  const [settingCount, setSettingCount] = useState(false)
  const beginCount = () => setSettingCount(true)
  const saveCount = (total: number) => {
    setSettingCount(false)
    if (total > 0) setTally(task.id, { done: 0, total })
  }
  const setGoal = (n: number | null) => {
    if (!r) return
    const { goal: _g, byDay: _b, ...rest } = r
    update(task.id, { repeat: n === null ? { ...rest, ...(r.freq === 'weekly' ? { byDay: [fromISO(r.from).getDay()] } : {}) } : { ...rest, goal: Math.max(1, Math.min(99, Math.round(n))) } })
  }
  if (gp) {
    const word = gp.freq === 'daily' ? 'a day' : gp.freq === 'weekly' ? 'a week' : 'a month'
    const win = gp
    const tick = (by: 1 | -1) => {
      if (by === 1) {
        update(task.id, { log: [...task.log, today()].sort() })
        sound.tickDone()
      } else {
        const inside = task.log.filter((d) => d >= win.from && d <= win.to)
        const at = task.log.lastIndexOf(inside[inside.length - 1])
        if (at >= 0) update(task.id, { log: task.log.filter((_, i) => i !== at) })
      }
    }
    return (
      <Box title="Progress" icon={<IconChart size={13} />} summary={goalText(gp)}>
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold tabular-nums text-lilac-700" aria-live="polite">{gp.done}</span>
            <span className="shrink-0 text-sm text-ink-soft">of</span>
            <NumberField label="Times" value={gp.goal} min={1} bare onChange={(n) => setGoal(n)} className="!h-auto !min-w-0 !rounded-none !border-0 !bg-transparent !px-0 !py-0 !text-sm !font-semibold !text-lilac-700 !shadow-none" />
            <span className="shrink-0 text-sm text-ink-soft">{word}</span>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <button type="button" aria-label="One fewer time" disabled={gp.done <= 0} onClick={() => tick(-1)} className="grid h-9 w-9 place-items-center rounded-full bg-lilac-100 text-xl font-medium text-lilac-700 shadow-sm transition hover:bg-lilac-200 active:scale-95 disabled:opacity-40 disabled:active:scale-100">−</button>
              <button type="button" aria-label="One more time" onClick={() => tick(1)} className="grid h-9 w-9 place-items-center rounded-full bg-lilac-600 text-xl font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-700 active:scale-95">+</button>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-ink-faint">
            {gp.freq !== 'daily' && (
              <label className="flex items-center gap-1">
                Starts
                <select
                  aria-label="Period starts"
                  value={r?.begins ?? ''}
                  onChange={(e) => update(task.id, { repeat: { ...r!, begins: e.target.value === '' ? undefined : Number(e.target.value) } })}
                  className="rounded-lg border border-lilac-200 bg-white/60 px-1.5 py-0.5 text-xs text-ink-soft"
                >
                  <option value="">{gp.freq === 'weekly' ? 'Your week' : '1st'}</option>
                  {gp.freq === 'weekly'
                    ? WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)
                    : Array.from({ length: 27 }, (_, i) => <option key={i} value={i + 2}>{i + 2}</option>)}
                </select>
              </label>
            )}
            <span aria-hidden> | </span>
            <button type="button" onClick={() => setGoal(null)} className="transition hover:text-ink">× Remove Count</button>
          </div>
        </div>
      </Box>
    )
  }
  return (
    <Box title="Progress" icon={<IconChart size={13} />} summary={pct + '% complete'}>
      <div className="flex items-center gap-3">
        <input type="range" min={0} max={100} step={1} value={pct} disabled={fromList} aria-label="Progress" onPointerDown={() => { holdPlace(task); const end = () => { releasePlace(task.id); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end) }; window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end) }} onChange={(e) => { setProgress(task.id, Number(e.target.value)); sound.sliderTick() }} className="soft progress-slider mx-0 min-w-0 flex-1 px-3" style={{ ['--fill' as string]: pct + '%' }} />
        <span className="w-10 shrink-0 text-right text-sm font-medium tabular-nums text-lilac-700" aria-live="polite">{pct}%</span>
      </div>
      <div>
        <span className="mb-1.5 block text-xs font-medium text-ink-soft">Stage</span>
        <div className="flex gap-1.5">
          {STATUSES.map((s) => (
            <button key={s.id} onClick={() => setStatus(task.id, s.id)} title={s.hint} className={'flex-1 whitespace-nowrap rounded-xl py-1.5 text-sm transition ' + (task.status === s.id ? 'bg-lilac-100 font-medium text-lilac-700 ring-1 ring-lilac-300' : 'bg-white/40 text-ink-soft hover:bg-white/70')}>
              {s.one}
            </button>
          ))}
        </div>
      </div>
      {fromList ? (
        <p className="text-xs text-ink-faint">Worked out from the entries ticked off ({task.items.filter((i) => i.done).length} of {task.items.length}).</p>
      ) : t ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <NumberField label="Items completed" value={t.done} max={t.total} onChange={(n) => setTally(task.id, { ...t, done: n })} />
            <span className="shrink-0 text-sm text-ink-soft">of</span>
            <NumberField label="Total items" value={t.total} min={1} bare onChange={(n) => setTally(task.id, { total: n, done: Math.min(t.done, n) })} className="!h-auto !min-w-0 !rounded-none !border-0 !bg-transparent !px-0 !py-0 !text-sm !font-semibold !text-lilac-700 !shadow-none" />
                        <div className="ml-auto flex shrink-0 items-center gap-2">
              <button type="button" aria-label="One fewer item completed" disabled={t.done <= 0} onClick={() => setTally(task.id, { ...t, done: t.done - 1 })} className="grid h-9 w-9 place-items-center rounded-full bg-lilac-100 text-xl font-medium text-lilac-700 shadow-sm transition hover:bg-lilac-200 active:scale-95 disabled:opacity-40 disabled:active:scale-100">−</button>
              <button type="button" aria-label="One more item completed" disabled={t.done >= t.total} onClick={() => { setTally(task.id, { ...t, done: t.done + 1 }); sound.tickDone() }} className="grid h-9 w-9 place-items-center rounded-full bg-lilac-600 text-xl font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-700 active:scale-95 disabled:opacity-40 disabled:active:scale-100">+</button>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-ink-faint">
            <button type="button" onClick={() => setTally(task.id, null)} className="transition hover:text-ink">× Remove Count</button>
            <span aria-hidden> | </span>
            <button type="button" onClick={onUseList} className="transition hover:text-lilac-700">Use list</button>
          </div>
        </div>
      ) : settingCount ? (
        <div className="flex items-center gap-2 text-sm text-ink-soft">
          <span>Total items</span>
          <NumberField label="Total items" value={0} min={1} onChange={saveCount} autoOpen />
        </div>
      ) : (
        <button type="button" onClick={per ? () => setGoal(3) : beginCount} className="text-xs font-medium text-lilac-700 underline decoration-lilac-300 underline-offset-2 transition hover:text-lilac-800">Count &gt;</button>
      )}
    </Box>
  )
}

/**
 * Something to do (or be at, or keep doing), in the order people reach for things: where it belongs, when it is due, the reminder, then the
 * rest. The type only decides which of these show (it is a layout, not a category): a list adds its entries.
 */
function TaskLayout({ task, links }: { task: Task; links: { href: string; label: string; who: string }[] }) {
  const update = useStore((s) => s.updateTask)
  const list = task.kind === 'list'
  const [repeatOpen, setRepeatOpen] = useState(() => !!task.repeat)
  const [focusListEntry, setFocusListEntry] = useState(false)
  const imageCount = task.images?.length || (task.image ? 1 : 0)
  const whenSummary = [task.day || task.due, task.time || task.dueTime].filter(Boolean).join(' · ')
  return (
    <>
      {/* a list is its entries first */}
      {task.kind === 'list' && <ListEditor task={task} autoFocusFirst={focusListEntry} />}
      {links.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {links.map((l) => (
            <a key={l.href} href={l.href} className="rounded-full bg-lilac-100 px-3.5 py-1.5 text-sm text-lilac-700 shadow-sm transition hover:bg-lilac-200">
              {l.label} {l.who}
            </a>
          ))}
        </div>
      )}
      <TagsBox task={task} />
      <Box title="When" icon={<IconCalendar size={13} />} startOpen={!list || !!(task.day || task.due || task.time || task.dueTime || task.repeat)} summary={whenSummary || (task.repeat ? describeRecurrence(task.repeat) : 'Not scheduled')}>
        <ScheduleFields task={task} />
        {task.kind !== 'list' && (
          <Twirl title="Repeat" icon={<IconRepeat size={13} />} summary={task.repeat ? describeRecurrence(task.repeat) : undefined} open={repeatOpen} onToggle={() => setRepeatOpen((o) => !o)}>
            <RepeatField task={task} />
            {!!task.repeat && <RecentStrip task={task} />}
          </Twirl>
        )}
      </Box>
      <Box title="Where" icon={<IconPin size={13} />} startOpen={!list || !!task.place} summary={task.place || 'No location'}>
        <PlaceField task={task} />
      </Box>
      <Box title="Images" icon={<IconImage size={13} />} startOpen={!!task.image || !list} summary={imageCount ? `${imageCount} image${imageCount === 1 ? '' : 's'}` : 'No images'}>
        <PictureField task={task} />
      </Box>
      <WhoBox task={task} />
      <Box title="Notes" icon={<IconNote size={13} />} startOpen={!task.notes} summary={task.notes ? task.notes.replace(/\s+/g, ' ').slice(0, 48) : 'Add notes'}>
        <NotesField task={task} />
      </Box>
      {(task.kind === 'task' || task.kind === 'list') && <ProgressBox task={task} onUseList={() => { update(task.id, { kind: 'list', tally: null }); setFocusListEntry(true) }} />}
      {/* both sliders on one line: most people never touch them (the priority grid does the fine tuning) */}
      <Box title="Priority" icon={<IconPriority size={13} />} startOpen={!list || task.importance !== 0.5 || task.urgency !== 0.3 || hasSize(task)} summary={`Importance ${Math.round(task.importance * 100)}% · Urgency ${Math.round(task.urgency * 100)}%${hasSize(task) ? ` · ${sizeInfo(sizeOf(task)).label}` : ''}`}>
        <div className="grid grid-cols-2 gap-4">
          <SoftSlider label="How much it matters" shown="Importance" compact left="a passing thought" right="super important" value={task.importance} onChange={(v) => update(task.id, { importance: v })} />
          <SoftSlider label="How urgent it is" shown="Urgency" compact left="whenever" right="right away!" value={task.urgency} onChange={(v) => update(task.id, { urgency: v })} actual={effectiveUrgency(task)} actualNote="raised by the deadline" />
        </div>
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-medium text-ink-soft">How big it is {hasSize(task) && <span className="font-normal text-ink-faint">({sizeInfo(sizeOf(task)).hint})</span>}</p>
          {/* (choosing the size that is already chosen clears it) */}
          <SegmentedToggle label="Size" value={hasSize(task) ? sizeOf(task) : null} options={SIZES} onChange={(v) => update(task.id, { size: task.size === v ? null : v })} fill />
        </div>
      </Box>
    </>
  )
}

/**
 * A picture for any item: it becomes the background of its bubble (tinted with the group's colour unless "Tint" is switched off, in which
 * case the bubble's outer ring still takes the colour). An item can have no title at all: the picture is then the reminder.
 */
function PictureField({ task }: { task: Task }) {
  const update = useStore((s) => s.updateTask)
  const showToast = useStore((s) => s.showToast)
  const input = useRef<HTMLInputElement>(null)
  const [viewer, setViewer] = useState<{ index: number; origin?: { left: number; top: number; width: number; height: number } } | null>(null)
  const images = task.images?.length ? task.images : task.image ? [task.image] : []
  const tinted = task.imageTint !== false
  // (`image` stays the first one, for older clients and the bubbles)
  const full = images.map((_, i) => task.full?.[i] ?? '')
  const setImages = (next: string[], nextFull: string[]) => update(task.id, { images: next, image: next[0], full: nextFull.some(Boolean) ? nextFull : undefined, ...(next.length ? {} : { imageTint: undefined }) })

  const reorder = useReorderGrid((from, to) => {
    if (from === to || from < 0 || to < 0 || from >= images.length || to >= images.length) return
    const next = [...images]
    next.splice(to, 0, ...next.splice(from, 1))
    const nextFull = [...full]
    nextFull.splice(to, 0, ...nextFull.splice(from, 1))
    setImages(next, nextFull)
  })
  const open = (index: number, button: HTMLButtonElement) => {
    if (reorder.consumedClick()) return
    const r = button.querySelector('img')?.getBoundingClientRect()
    setViewer({ index, origin: r && { left: r.left, top: r.top, width: r.width, height: r.height } })
  }
  const remove = async (at: number) => {
    const ok = await askConfirm({ title: 'Remove this image?', message: 'This image will be removed from this item.', confirmLabel: 'Remove', cancelLabel: 'Keep', danger: true })
    if (!ok) return
    setImages(images.filter((_, i) => i !== at), full.filter((_, i) => i !== at))
    setViewer(null)
  }

  return (
    <div className="space-y-2">
      {images.length > 0 ? (
        <>
          <div className="grid grid-cols-2 gap-2" {...reorder.gridProps}>
            {images.map((src, i) => {
              const dragging = reorder.drag
              return (
                <div
                  key={src + i}
                  {...reorder.itemProps(i)}
                  className={`group relative touch-none overflow-hidden rounded-2xl border bg-white/40 transition-all ${dragging?.from === i ? 'scale-[.96] opacity-60' : ''} ${dragging && dragging.to === i && dragging.from !== i ? 'border-lilac-500 ring-2 ring-lilac-300' : 'border-white/70'}`}
                >
                  <button type="button" onClick={(e) => open(i, e.currentTarget)} aria-label={`View image ${i + 1}`} className="block w-full cursor-grab">
                    <img src={src} alt="" draggable={false} className="h-32 w-full object-cover transition group-hover:scale-[1.02]" />
                  </button>
                  <span className="pointer-events-none absolute bottom-1.5 left-2 rounded-full bg-black/45 px-1.5 py-0.5 text-[10px] text-white opacity-0 transition group-hover:opacity-100">Drag to reorder</span>
                  <button type="button" onClick={() => void remove(i)} aria-label={`Remove image ${i + 1}`} className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-ink-soft shadow transition hover:text-danger-deep">
                    <IconClose size={13} />
                  </button>
                </div>
              )
            })}
            <button type="button" onClick={() => input.current?.click()} className="flex min-h-32 items-center justify-center gap-2 rounded-2xl border border-dashed border-lilac-300 bg-white/25 px-3 text-sm text-lilac-700 transition hover:bg-white/65">
              <IconPlus size={14} /> Add images
            </button>
          </div>
          <label className="flex cursor-pointer items-center gap-2 px-1 text-sm text-ink-soft">
            <input type="checkbox" checked={tinted} onChange={(e) => update(task.id, { imageTint: e.target.checked ? undefined : false })} className="h-4 w-4 accent-[var(--color-lilac-500)]" />
            Tint images with the group’s color
          </label>
          {viewer && <ImageViewer images={images} full={full} workspaceId={task.workspaceId} initialIndex={viewer.index} origin={viewer.origin} onClose={() => setViewer(null)} />}
        </>
      ) : (
        <button type="button" onClick={() => input.current?.click()} className="glass-soft flex w-full items-center justify-center gap-2 rounded-2xl px-3 py-3 text-sm text-lilac-700 transition hover:bg-white/80">
          <IconPlus size={14} /> Add images
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Choose images"
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (!files.length) return
          try {
            // everything an item holds must stay under what the server takes (64 KB), so the pictures share what is left
            const used = JSON.stringify({ ...task, image: undefined, images: [], full: undefined }).length + images.reduce((n, src) => n + src.length + 60, 0)
            const each = Math.min(18_000, Math.floor((MAX_ITEM_BYTES - 6_000 - used) / files.length) - 60)
            if (each < 5_000) throw new Error('This item is full of pictures. Remove one to add another.')
            const made = await Promise.all(files.map(async (file) => {
              const p = await pictureFrom(file, each)
              return { thumb: p.thumb, id: await keepFull(p.blob) }
            }))
            setImages([...images, ...made.map((m) => m.thumb)], [...full, ...made.map((m) => m.id)])
          } catch (err) {
            showToast((err as Error).message)
          }
        }}
      />
    </div>
  )
}

/** An idea (once called a notion): a scribble on the back of a napkin. Where it belongs, the words (a big box), a picture. Nothing else. */
function NotionFields({ task }: { task: Task }) {
  const update = useStore((s) => s.updateTask)
  return (
    <>
      <TagInput taskId={task.id} />
      <textarea
        value={task.notes}
        onChange={(e) => update(task.id, { notes: e.target.value })}
        placeholder="Jot it down: a thought, a link, something to remember…"
        aria-label="Notes"
        rows={9}
        className="well w-full resize-y rounded-2xl px-3.5 py-3 text-sm leading-relaxed"
      />
      <PictureField task={task} />
    </>
  )
}

/** Every editable field of a task, one under another. Used by the side panel and by the quick-add box. */
export function TaskFields({ task, withKind = true }: { task: Task; withKind?: boolean }) {
  const people = useStore((s) => s.people)
  const update = useStore((s) => s.updateTask)
  const linked = people.filter((p) => task.personIds.includes(p.id))
  const links = linked.flatMap((p) => allLinks(p).map((l) => ({ ...l, who: p.name.split(' ')[0] })))
  const kindToggle = withKind && (
    <div className="space-y-1.5">
      <SegmentedToggle label="Type" value={task.kind} options={KINDS} onChange={(k) => update(task.id, { kind: k })} />
      <KindHint kind={task.kind} className="px-0.5" />
    </div>
  )
  return (
    <>
      {kindToggle}
      {task.kind === 'idea' ? <NotionFields task={task} /> : <TaskLayout task={task} links={links} />}
    </>
  )
}

export function TaskDetail() {
  // on a phone the footer rides up above the on-screen keyboard, right beside the keyboard's own Done, and is easy to hit by mistake: while typing it is out of the way
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    const check = () => setTyping(typingOnTouch())
    const later = () => window.setTimeout(check, 0) // (focus is not on the next field until the event is over)
    document.addEventListener('focusin', check)
    document.addEventListener('focusout', later)
    return () => {
      document.removeEventListener('focusin', check)
      document.removeEventListener('focusout', later)
    }
  }, [])
  const id = useStore((s) => s.selectedId)
  const live = useStore((s) => s.tasks.find((t) => t.id === s.selectedId))
  const update = useStore((s) => s.updateTask)
  const del = useStore((s) => s.deleteTask)
  const duplicate = useStore((s) => s.duplicateTask)
  const showToast = useStore((s) => s.showToast)
  const select = useStore((s) => s.select)
  const checkContact = useStore((s) => s.checkContact)
  const titleRef = useRef<HTMLInputElement>(null)
  const [editingTitle, setEditingTitle] = useState(false)

  // keep the last task around so the panel can animate out
  const last = useRef(live)
  if (live) last.current = live
  const task = live ?? last.current
  const { mounted, closing } = useExit(!!id && !!live, 240)

  // "Saved" blinks whenever something about the task changes
  const sig = task ? JSON.stringify([task.title, task.notes, task.kind, task.images, task.image, task.items, task.listStyle, task.time, task.endTime, task.place, task.log, task.repeat, task.remindAt, task.status, task.importance, task.urgency, task.size, task.start, task.due, task.day, task.rollover, task.dueRemindAt, task.place, task.days, task.folderIds, task.personIds]) : ''
  const [savedTick, setSavedTick] = useState(0)
  const firstSig = useRef(sig)
  useEffect(() => {
    if (sig !== firstSig.current) setSavedTick((n) => n + 1)
    firstSig.current = sig
  }, [sig])
  useEffect(() => {
    firstSig.current = sig
    setSavedTick(0)
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!id) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement && e.target.getAttribute('aria-label') === 'Add tag')) select(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [id, select])

  // a fresh, still-unnamed item opens ready to type; an existing one opens as plain text
  useEffect(() => {
    const fresh = !!id && (live?.title === 'New task' || live?.title === '')
    setEditingTitle(fresh)
    if (fresh) requestAnimationFrame(() => titleRef.current?.select())
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!task || !mounted) return null


  return (
    <>
      <div className={`fixed inset-0 z-[var(--z-panel-back)] bg-ink/10 transition-opacity md:hidden ${closing ? 'opacity-0' : 'opacity-100'}`} onClick={() => select(null)} />
      <section
        className={`glass glass-strong fixed inset-x-0 bottom-[var(--kb,0px)] pl-[var(--safe-l)] pr-[var(--safe-r)] md:px-0 z-[var(--z-panel)] flex max-h-[min(88dvh,calc(100dvh-var(--kb,0px)-0.75rem))] flex-col transition-[bottom,max-height] duration-200 ease-out rounded-t-3xl md:inset-x-auto md:bottom-3 md:right-[max(0.75rem,var(--safe-r))] md:top-3 md:max-h-none md:w-[24rem] md:rounded-3xl ${
          closing ? 'slide-out-right' : 'slide-in-right'
        }`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Task details"
      >
        <header className="relative z-10 flex shrink-0 items-start gap-3 border-b border-white/65 px-5 pb-3 pt-5 shadow-[0_4px_12px_-12px_rgba(60,40,90,.35)]">
          {/* stays level with the first line of the title when it wraps */}
          <span className="mt-[5px] shrink-0">
            <DoneButton task={task} size={26} />
          </span>
          {editingTitle ? (
            <input
              ref={titleRef}
              autoFocus
              value={task.title}
              onChange={(e) => update(task.id, { title: e.target.value })}
              onBlur={() => {
                checkContact(task.id)
                setEditingTitle(false)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  e.stopPropagation()
                  e.currentTarget.blur()
                }
              }}
              placeholder="What’s floating in your mind?"
              aria-label="Title"
              className="well min-w-0 flex-1 rounded-xl px-3 py-1.5 font-display text-xl placeholder:text-ink-faint"
            />
          ) : (
            // plain, easy-to-read text; tap it to edit
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              aria-label="Edit title"
              className={`group flex min-w-0 flex-1 items-center gap-2 rounded-xl py-1 text-left font-display text-xl leading-snug transition hover:bg-white/40 ${task.title ? '' : 'text-ink-faint'}`}
            >
              <span className="min-w-0 break-words">{task.title || 'Untitled'}</span>
              <span className="shrink-0 text-ink-faint/70 transition group-hover:text-lilac-600">
                <IconPencil size={14} />
              </span>
            </button>
          )}
          <Tip label="Close">
            <button onClick={() => select(null)} className="-mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-soft transition hover:bg-white/70 hover:text-ink">
              <IconClose size={16} />
            </button>
          </Tip>
        </header>

        <div className="scroll-soft min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pt-2" style={{ paddingBottom: 'calc(1.5rem + var(--kb, 0px) * 0.5)' }}>
          <TaskFields task={task} />
        </div>

        <footer hidden={typing} className="space-y-3 border-t border-white/60 px-5 pb-4 pt-3">
          
          <div className="flex items-center gap-2">
            <button
              onClick={async () => {
                if (await askConfirm({ title: 'Delete this item?', message: `“${task.title || 'Untitled'}” will be deleted.`, confirmLabel: 'Delete', cancelLabel: 'Keep', danger: true })) del(task.id)
              }}
              className="flex items-center gap-1.5 rounded-full px-2 py-1 text-xs text-ink-faint transition hover:text-danger-deep"
            >
              <IconTrash size={14} /> Delete
            </button>
            <button
              onClick={() => {
                const id = duplicate(task.id)
                if (id) {
                  select(id)
                  showToast(`Copied as “${useStore.getState().tasks.find((x) => x.id === id)?.title}”.`)
                }
              }}
              className="flex items-center gap-1.5 rounded-full px-2 py-1 text-xs text-ink-faint transition hover:text-lilac-700"
            >
              <IconCopy size={14} /> Duplicate
            </button>
            <span key={savedTick} className={`ml-auto flex items-center gap-1 text-xs text-lilac-600 ${savedTick ? 'saved-blink' : ''}`} aria-live="polite">
              <IconCheck size={13} /> Saved automatically
            </span>
            <button onClick={() => select(null)} className="rounded-full bg-lilac-500 px-4 py-1.5 text-sm font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600">
              Ok
            </button>
          </div>
        </footer>
      </section>
    </>
  )
}
