import { useMemo, useRef, useState } from 'react'
import { formatBirthday } from '../../core/locale'
import { fuzzyScore } from '../../core/fuzzy'
import { useStore } from '../../state/store'
import { IconClose, IconHeart, IconLink, IconPlus } from '../icons'
import { openPerson } from '../PeopleDialogs'
import { allCategories, orderCategories, sortName, wantsLetters, type NameSort } from '../../core/people'
import { SegmentedToggle } from '../SegmentedToggle'
import { HScrollStrip } from '../HScrollStrip'
import { HOLD_MS, HOLD_SLOP } from '../holdRule'
import { Avatar, CountBubble } from '../shared'
import { Tip } from '../Tip'

// the toggle names groups of people, so the presets read as plurals (a category itself stays as it was typed)
const PLURAL: Record<string, string> = { friend: 'Friends', coworker: 'Coworkers', colleague: 'Colleagues', neighbor: 'Neighbors', business: 'Businesses', classmate: 'Classmates', relative: 'Relatives' }

const FAV = '__fav'
const NONE = '__none'

/** Everyone you know. Heart the ones who should be one tap away in the sidebar. */
export function AddressBook() {
  const people = useStore((s) => s.people)
  const allTasks = useStore((s) => s.tasks)
  const tasks = useMemo(() => allTasks.filter((t) => !t.draft), [allTasks])
  const toggle = useStore((s) => s.togglePersonFavorite)
  const setScope = useStore((s) => s.setScope)
  const [q, setQ] = useState('')
  // the tab: everyone (null), the favorites, those in no category, or one category by name
  const [cat, setCat] = useState<string | null>(null)
  const [added, setAdded] = useState<string[]>([]) // (categories made here and still empty: they last until someone is put in one)
  const [naming, setNaming] = useState(false)
  const [draft, setDraft] = useState('')
  const [by, setBy] = useState<NameSort>(() => {
    try {
      return localStorage.getItem('lilac-book-sort') === 'last' ? 'last' : 'first'
    } catch {
      return 'first'
    }
  })
  const pickBy = (v: NameSort) => {
    setBy(v)
    try {
      localStorage.setItem('lilac-book-sort', v)
    } catch {
      /* not remembered */
    }
  }
  const order = useStore((s) => s.settings.categoryOrder)
  const setSetting = useStore((s) => s.setSetting)
  const cats = orderCategories([...allCategories(people), ...added.filter((a) => !allCategories(people).some((c) => c.toLowerCase() === a.toLowerCase()))], order)
  const strip = useRef<HTMLDivElement>(null)
  const dragged = useRef(false)
  // a category tab is picked up with a press and carried along the row (a finger must rest on it first, so scrolling the row is not a drag)
  const carryTab = (e: React.PointerEvent, c: string) => {
    if (e.button !== 0) return
    const touch = e.pointerType === 'touch'
    const sx = e.clientX
    const sy = e.clientY
    let armed = !touch
    let list = cats
    dragged.current = false
    const block = (ev: TouchEvent) => armed && ev.cancelable && ev.preventDefault()
    const timer = touch ? window.setTimeout(() => (armed = true), HOLD_MS) : 0
    const end = () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('touchmove', block)
    }
    const move = (ev: PointerEvent) => {
      const far = Math.hypot(ev.clientX - sx, ev.clientY - sy)
      if (!armed) return far > HOLD_SLOP ? end() : undefined
      if (!dragged.current && far < 6) return
      dragged.current = true
      const tabs = [...(strip.current?.querySelectorAll<HTMLElement>('[data-cat-tab]') ?? [])]
      let best = -1
      let bestD = Infinity
      tabs.forEach((t, i) => {
        const r = t.getBoundingClientRect()
        const d = Math.abs(ev.clientX - (r.left + r.width / 2))
        if (d < bestD) (bestD = d), (best = i)
      })
      const from = list.indexOf(c)
      if (best < 0 || best === from) return
      const next = [...list]
      next.splice(best, 0, ...next.splice(from, 1))
      list = next
      setSetting('categoryOrder', next)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    window.addEventListener('touchmove', block, { passive: false })
  }
  const inCategory = (p: (typeof people)[number], c: string) => (p.categories ?? []).some((x) => x.toLowerCase() === c.toLowerCase())
  const countOf = (c: string | null) => found.filter((p) => inTab(p, c)).length
  // judged on the whole book, so the headings don't come and go as you search or filter
  const letters = wantsLetters(people)

  // the search looks through everyone; the tabs then narrow what it found (and their counts say where the matches are)
  const found = useMemo(() => {
    const t = q.trim()
    return t ? people.filter((p) => `${p.name} ${p.company ?? ''} ${p.email} ${p.phone} ${(p.extras ?? []).map((x) => x.value).join(' ')}`.toLowerCase().includes(t.toLowerCase()) || fuzzyScore(t, p.name) >= 0.6) : people
  }, [people, q])
  const inTab = (p: (typeof people)[number], c: string | null) => (c === null ? true : c === FAV ? p.favorite && !p.isMe : c === NONE ? !(p.categories ?? []).length : inCategory(p, c))
  const rows = useMemo(() => [...found.filter((p) => inTab(p, cat))].sort((a, b) => sortName(a, by).localeCompare(sortName(b, by))), [found, cat, by]) // eslint-disable-line react-hooks/exhaustive-deps
  // how many open tasks each person has, counted once rather than for every row
  const open = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of tasks) if (t.status !== 'done') for (const id of t.personIds) m.set(id, (m.get(id) ?? 0) + 1)
    return m
  }, [tasks])
  const groups = useMemo(() => {
    const m = new Map<string, typeof rows>()
    for (const p of rows) {
      const k = (sortName(p, by)[0] ?? '#').toUpperCase()
      m.set(k, [...(m.get(k) ?? []), p])
    }
    return [...m]
  }, [rows, by])

  return (
    <div className="glass flex h-full min-h-0 flex-col rounded-[2rem] p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2.5">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search people…"
          aria-label="Search people"
          className="well min-w-0 flex-1 rounded-xl px-3.5 py-2 text-sm placeholder:text-ink-faint md:max-w-64 md:flex-none md:basis-64"
        />
        <Tip label="Add a person">
          <button onClick={() => openPerson()} aria-label="Add a person" className="grid h-9 w-9 place-items-center rounded-full bg-lilac-500 text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600 md:ml-auto">
            <IconPlus size={16} />
          </button>
        </Tip>
      </div>
      {/* the categories are the tabs of a card index along the top: everyone, the favorites, then each category (a person is under every one they have) */}
      <div className="mt-3">
      <HScrollStrip>
      <div ref={strip} role="tablist" aria-label="Category" className="flex items-end gap-1 px-1">
        {[{ id: null as string | null, label: 'All', cat: false }, { id: FAV, label: 'Favorites', cat: false }, ...cats.map((c) => ({ id: c as string | null, label: PLURAL[c.toLowerCase()] ?? c, cat: true })), ...(countOf(NONE) ? [{ id: NONE, label: 'Others', cat: false }] : [])].map((t) => {
          const on = cat === t.id
          return (
            <button
              key={t.id ?? '__all'}
              role="tab"
              aria-selected={on}
              {...(t.cat ? { 'data-cat-tab': '', title: 'Drag to put the categories in your own order', onPointerDown: (e: React.PointerEvent) => carryTab(e, t.id as string) } : {})}
              onClick={() => (dragged.current ? (dragged.current = false) : setCat(t.id))}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-xl border-b-2 px-3 py-1.5 text-sm transition ${on ? 'border-lilac-500 bg-white/70 font-medium text-lilac-700' : 'border-transparent text-ink-soft hover:bg-white/40'}`}
            >
              {t.label}
              <span className="text-[0.7rem] tabular-nums text-ink-faint">{countOf(t.id)}</span>
            </button>
          )
        })}
        {naming ? (
          <form
            className="flex shrink-0 items-center gap-1 pb-1"
            onSubmit={(e) => {
              e.preventDefault()
              const n = draft.trim()
              if (n) {
                if (!cats.some((c) => c.toLowerCase() === n.toLowerCase())) setAdded((a) => [...a, n])
                setCat(cats.find((c) => c.toLowerCase() === n.toLowerCase()) ?? n)
              }
              setDraft('')
              setNaming(false)
            }}
          >
            <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="New category name" placeholder="Category" className="well w-28 rounded-lg px-2 py-1 text-sm" />
            <button type="button" aria-label="Cancel" onClick={() => { setDraft(''); setNaming(false) }} className="text-ink-faint hover:text-ink">
              <IconClose size={12} />
            </button>
          </form>
        ) : (
          <Tip label="Add a category">
            <button onClick={() => setNaming(true)} aria-label="Add a category" className="mb-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-faint transition hover:bg-white/60 hover:text-lilac-600">
              <IconPlus size={14} />
            </button>
          </Tip>
        )}
      </div>
      </HScrollStrip>
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs text-ink-soft">
        <span>Sort by</span>
        <SegmentedToggle label="Sort by" value={by} options={[{ id: 'first', label: 'First name' }, { id: 'last', label: 'Last name' }]} onChange={(v) => pickBy(v as NameSort)} />
      </div>
      <div className="scroll-soft mt-2 min-h-0 flex-1 overflow-y-auto">
        {groups.map(([letter, list]) => (
          <section key={letter} className="mb-2">
            {letters && <h3 className="px-2 pb-0.5 font-display text-xs font-semibold uppercase tracking-[0.16em] text-ink-faint">{letter}</h3>}
            {list.map((p) => {
              const n = open.get(p.id) ?? 0
              return (
                <div key={p.id} className="group flex items-center gap-3 rounded-2xl px-2 py-1.5 transition hover:bg-white/50">
                  <button onClick={() => openPerson({ id: p.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <Avatar person={p} size={36} />
                    <span className="min-w-0">
                      <span className="block truncate text-[0.95rem]">
                        {p.name}
                        {p.link && (
                          <span className="ml-1.5 inline-block align-middle text-lilac-500" title="Connected: kept up to date by them" role="img" aria-label="Connected">
                            <IconLink size={13} />
                          </span>
                        )}
                        {p.isMe && <span className="ml-1.5 rounded-full bg-lilac-100 px-1.5 py-0.5 align-middle text-[0.62rem] font-medium text-lilac-700">Me</span>}
                      </span>
                      <span className="block truncate text-xs text-ink-soft">{[...(p.categories ?? []), p.company, p.phone, p.email, p.birthday ? `Birthday ${formatBirthday(p.birthday)}` : ''].filter(Boolean).join(' · ') || 'No details yet'}</span>
                    </span>
                  </button>
                  <button onClick={() => setScope({ type: 'person', id: p.id })} className="shrink-0 transition hover:scale-110" title="Show their open tasks" aria-label={`${n} open tasks for ${p.name}`}>
                    <CountBubble n={n} />
                  </button>
                  <Tip label={p.favorite ? 'Remove from sidebar' : 'Keep in the sidebar'}>
                    <button
                      onClick={() => toggle(p.id)}
                      aria-pressed={p.favorite}
                      aria-label={p.favorite ? `Unfavorite ${p.name}` : `Favorite ${p.name}`}
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition hover:bg-white/70 ${p.favorite ? 'text-lilac-500' : 'text-ink-faint'}`}
                    >
                      <IconHeart size={18} filled={p.favorite} />
                    </button>
                  </Tip>
                </div>
              )
            })}
          </section>
        ))}
        {rows.length === 0 && cat !== null && q.trim() && found.length > 0 && (
          <p className="px-3 pt-6 text-center text-sm text-ink-soft">
            Nobody here, but {found.length} {found.length === 1 ? 'match is' : 'matches are'} in other tabs.{' '}
            <button onClick={() => setCat(null)} className="text-lilac-700 underline-offset-2 hover:underline">
              Show all
            </button>
          </p>
        )}
        {rows.length === 0 && !(cat !== null && q.trim() && found.length > 0) && <p className="px-3 py-8 text-center font-display text-lg italic text-ink-faint">{people.length ? (cat !== null && !q.trim() ? 'No one here yet. Open someone’s details to put them in this category.' : 'No one by that name.') : 'No one yet. Add the people you keep in touch with.'}</p>}
      </div>
    </div>
  )
}
