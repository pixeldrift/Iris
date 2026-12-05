import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { addDays, toISO, today } from '../../core/dates'
import { formatDate } from '../../core/locale'
import { bestDayAndWeek, evaluate, levelFor, longestStreak, ordinary, secrets, streakNow, totalPoints, ACHIEVEMENT_BY_ID, type Counters, type Result, type Tier, type Achievement, type AchievementGroup } from '../../core/achievements'
import { useStore } from '../../state/store'
import { useAchievements } from '../../state/achievements'
import { ownOnly } from '../../core/achievements'
import { useExit } from '../anim'
import { useDialogKeys } from '../dialogs'
import { Flower } from '../Flower'
import { IconChevron } from '../icons'
import { ScrollFade } from '../ScrollFade'

const GROUPS: AchievementGroup[] = ['First steps', 'Exploring', 'Doing', 'Rhythm']
const GROUP_NOTE: Record<AchievementGroup, string> = {
  'First steps': 'the first time for everything',
  Exploring: 'finding features',
  Doing: 'getting things done and organised',
  Rhythm: 'streaks, milestones, and building habits',
}

const tierBg: Record<Tier, string> = {
  Bronze: 'from-orange-100 to-white',
  Silver: 'from-slate-200 to-white',
  Gold: 'from-amber-200 via-yellow-100 to-white',
}
const tierText: Record<Tier, string> = { Bronze: '#8a5a2b', Silver: '#5d6b7a', Gold: '#9a7414' }

/** A progress bar like the ones elsewhere in the app: a visible track with its own edge, so the whole length can be seen against the filled part. */
function Bar({ value, of, label, className = '' }: { value: number; of: number; label: string; className?: string }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, of)) * 100))
  return (
    <span role="progressbar" aria-valuemin={0} aria-valuemax={of} aria-valuenow={Math.min(value, of)} aria-label={label} className={`block h-2 overflow-hidden rounded-full border border-lilac-300/70 bg-white/60 ${className}`}>
      <span className="block h-full rounded-full bg-gradient-to-r from-lilac-300 to-lilac-500 transition-[width] duration-700" style={{ width: `${pct}%` }} />
    </span>
  )
}

const CLOSED_KEY = 'lilac-garden-closed'
const loadClosed = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

const when = (ms: number) => formatDate(toISO(new Date(ms)))

function Tile({ t, earned, result, onOpen }: { t: Achievement; earned?: number; result?: Result; onOpen: () => void }) {
  const on = !!earned
  const p = result?.progress
  return (
    <button type="button" onClick={onOpen} aria-label={on ? `${t.name}, earned` : `${t.name}, not earned yet`} className={`group relative flex flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center transition ${on ? 'glass-soft hover:-translate-y-0.5 hover:bg-white/80' : 'bg-white/25 hover:bg-white/40'}`}>
      <span className={`relative grid h-16 w-16 place-items-center rounded-2xl ${on ? `bg-gradient-to-b ${tierBg[t.tier]} shadow-inner` : 'bg-white/30'}`}>
        <span className={on ? '' : 'opacity-30 grayscale'}>
          <Flower hue={on ? t.hue : 285} shape={t.shape} size={44} />
        </span>
      </span>
      <span className={`line-clamp-2 text-[0.72rem] leading-tight ${on ? 'text-ink' : 'text-ink-faint'}`}>{t.name}</span>
      {p && !on && <Bar value={p[0]} of={p[1]} label={`${t.name}: ${p[0]} of ${p[1]}`} className="mt-auto w-full" />}
    </button>
  )
}

/** A secret not yet found: nothing about it, not even its name. */
function SecretTile({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-label="A secret achievement, not found yet" className="flex flex-col items-center gap-1.5 rounded-2xl bg-white/25 p-2.5 text-center transition hover:bg-white/40">
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-white/30 font-display text-3xl italic text-ink-faint/60">?</span>
      <span className="text-[0.72rem] leading-tight text-ink-faint">More to find</span>
    </button>
  )
}

/** The card that opens when an achievement is tapped: one at a time. */
function AchievementCard({ id, earned, result, onClose }: { id: string | null; earned: Record<string, number>; result?: Result; onClose: () => void }) {
  const { mounted, closing } = useExit(!!id, 220)
  const panel = useRef<HTMLDivElement>(null)
  const last = useRef<string | null>(null)
  if (id) last.current = id
  useDialogKeys(panel, !!id, onClose)
  const t = last.current === '__secret' ? null : last.current ? ACHIEVEMENT_BY_ID.get(last.current) : null
  if (!mounted) return null
  const secretLocked = last.current === '__secret'
  const got = t ? earned[t.id] : undefined
  const hidden = secretLocked || (!!t?.secret && !got)
  const hue = hidden || !t ? 285 : got ? t.hue : 285
  const locked = hidden || !got
  const p = result?.progress
  return createPortal(
    <div className={`fixed inset-0 z-[var(--z-modal)] grid place-items-center bg-[#3a2a55]/35 p-4 backdrop-blur-[2px] ${closing ? 'pop-out' : 'pop-in'}`} onClick={onClose} role="presentation">
      <div ref={panel} role="dialog" aria-modal="true" aria-label={hidden ? 'A secret achievement' : t!.name} tabIndex={-1} onClick={(e) => e.stopPropagation()} className="relative w-[18rem] max-w-full rounded-[1.6rem] p-2.5 shadow-[0_24px_60px_-20px_rgb(var(--lr-700)/0.55)] outline-none" style={{ background: locked ? 'linear-gradient(160deg,#ece6f4,#d9d0e6)' : `linear-gradient(155deg, hsl(${hue} 70% 88%), hsl(${hue} 60% 96%) 45%, hsl(${(hue + 40) % 360} 70% 90%))` }}>
        <div className="rounded-[1.25rem] border border-white/80 bg-white/70 p-3 backdrop-blur">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-lg font-bold italic leading-tight" style={{ color: locked ? '#6d6480' : `hsl(${hue} 45% 32%)` }}>
              {hidden ? 'A secret' : t!.name}
            </h3>
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 -mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/80 text-ink-soft shadow-sm transition hover:bg-white">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                <path d="M2 2l8 8M10 2l-8 8" />
              </svg>
            </button>
          </div>
          <div className="relative mt-2 grid aspect-[4/3] place-items-center overflow-hidden rounded-2xl" style={{ background: locked ? 'radial-gradient(circle at 50% 45%, #fff, #e4dcef)' : `radial-gradient(circle at 50% 45%, #fff 0%, hsl(${hue} 80% 90%) 55%, hsl(${hue} 60% 80%) 100%)` }}>
            {!locked &&
              [[14, 18, 5], [82, 22, 7], [20, 76, 6], [78, 72, 4], [50, 10, 4], [90, 52, 5]].map(([x, y, sz], i) => (
                <span key={i} className="absolute rounded-full bg-white/90 shadow-[0_0_8px_2px_rgba(255,255,255,0.9)]" style={{ left: `${x}%`, top: `${y}%`, width: sz, height: sz }} />
              ))}
            {hidden || !t ? (
              <span className="font-display text-7xl italic text-ink-faint/50">?</span>
            ) : (
              <span className={locked ? 'opacity-25 grayscale' : 'drop-shadow-[0_6px_10px_rgba(80,50,130,0.25)]'}>
                <Flower hue={hue} shape={t.shape} size={locked ? 96 : 112} />
              </span>
            )}
          </div>
          {hidden || !t ? (
            <div className="mt-2 rounded-xl bg-white/80 px-3 py-3 text-center text-sm text-ink-soft">A secret. You’ll know when you stumble on it.</div>
          ) : (
            <>
              <div className="mt-2 flex items-center justify-between text-[0.7rem] text-ink-soft">
                <span className="font-semibold uppercase tracking-[0.12em]" style={{ color: tierText[t.tier] }}>
                  {t.secret ? 'Secret · ' : ''}
                  {t.tier}
                </span>
                <span>{t.group}</span>
              </div>
              <div className="mt-2 rounded-xl bg-white/80 px-3 py-2.5">
                <p className="text-sm text-ink">{t.how}</p>
                {got && <p className="mt-1.5 font-display text-sm italic text-ink-soft">“{t.line}”</p>}
                {p && !got && (
                  <div className="mt-2">
                    <Bar value={p[0]} of={p[1]} label={`${p[0]} of ${p[1]}`} />
                    <div className="mt-1 text-[0.7rem] tabular-nums text-ink-soft">
                      {p[0]} of {p[1]}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
          <div className="mt-2 flex items-center justify-between text-[0.72rem] text-ink-faint">
            <span>{got ? `Earned ${when(got)}` : hidden ? '' : 'Not earned yet'}</span>
            {!hidden && t && <span className="rounded-full bg-white/85 px-2.5 py-0.5 font-medium tabular-nums text-lilac-700">{t.points} points</span>}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

const Best = ({ big, unit, small, hint }: { big: string; unit: string; small: string; hint: string }) => (
  <div className="glass-soft min-w-0 rounded-2xl px-3.5 py-2.5">
    <div className="font-display text-2xl leading-none text-lilac-700">
      {big} <span className="font-sans text-[0.7rem] font-normal text-ink-soft">{unit}</span>
    </div>
    <div className="mt-1 text-xs font-medium text-ink">{small}</div>
    <div className="text-[0.68rem] leading-snug text-ink-faint">{hint}</div>
  </div>
)

const range = (from: string, to: string) => `${formatDate(from)} – ${formatDate(to)}`

/** Level, streak, personal bests and the achievements shelf. */
export function Garden() {
  const { counters, earned, open, setOpen, on } = useAchievements()
  const tasks = useStore((s) => s.tasks)
  const folders = useStore((s) => s.folders)
  const people = useStore((s) => s.people)
  const now = Date.now()
  const day = today()
  const results = useMemo(() => {
    const w = ownOnly({ tasks, folders, people, popGames: 0 })
    return evaluate({ tasks: w.tasks, folders: w.folders, people: w.people, counters: counters as Counters, today: day, now })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, folders, people, counters, day])
  const points = totalPoints(counters, earned)
  const lv = levelFor(points)
  const streak = streakNow(counters.doneByDay, day)
  const best = bestDayAndWeek(counters.doneByDay)
  const longest = Math.max(counters.longestStreak, longestStreak(counters.doneByDay))
  const dots = Array.from({ length: 14 }, (_, i) => (counters.doneByDay[addDays(day, i - 13)] ?? 0) > 0)
  const foundSecrets = secrets.filter((t) => earned[t.id])
  const count = ordinary.filter((t) => earned[t.id]).length
  const openId = open
  const [closed, setClosed] = useState<string[]>(loadClosed)
  const toggle = (g: string) =>
    setClosed((c) => {
      const next = c.includes(g) ? c.filter((x) => x !== g) : [...c, g]
      try {
        localStorage.setItem(CLOSED_KEY, JSON.stringify(next))
      } catch {
        /* not remembered */
      }
      return next
    })
  return (
    // (only up and down: a sideways drag must not move it, even a little)
    <ScrollFade className="overflow-x-hidden! overscroll-x-none pr-1">
      <div className="space-y-4 pb-3">
        {!on && <p className="rounded-xl bg-white/50 px-3 py-2 text-xs text-ink-soft">Achievements and points are switched off in Settings. What you have earned stays here.</p>}
        <section className="glass-soft rounded-3xl p-4">
          <div className="flex items-center gap-4">
            <div className="relative grid h-20 w-20 shrink-0 place-items-center rounded-full bg-gradient-to-b from-lilac-100 to-white shadow-inner">
              <Flower hue={285} shape="lily" size={Math.min(60, 44 + lv.level * 2)} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">Your garden</div>
              <h2 className="font-display text-2xl italic leading-tight text-lilac-700">Level {lv.level}</h2>
              <div className="text-ink-soft">
                <b className="font-display text-3xl font-normal leading-none text-ink">{points}</b> <span className="text-sm">points</span>
              </div>
              <div className="mb-1.5 text-xs text-ink-soft">{lv.next - points} more for Level {lv.level + 1}</div>
              <Bar value={lv.into} of={Math.max(1, lv.next - lv.at)} label={`Progress to Level ${lv.level + 1}`} className="h-2.5" />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/60 pt-3">
            <Flower hue={45} shape="sunflower" size={30} />
            <div className="flex items-center gap-2">
              <span className="font-display text-3xl leading-none text-lilac-700">{streak}</span>
              <div className="text-xs leading-snug">
                <div className="text-sm text-ink">{streak === 1 ? 'day' : 'days'} in a row</div>
                <div className="text-ink-soft">of finishing something · best {longest}</div>
              </div>
            </div>
            <div className="flex gap-[3px]" aria-label="The last two weeks">
              {dots.map((d, i) => (
                <span key={i} className={`h-3 w-3 rounded-full ${d ? 'bg-lilac-500' : 'border-[1.5px] border-lilac-300'} ${i === 13 ? 'ring-2 ring-lilac-300' : ''}`} />
              ))}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-2 gap-2">
          <Best big={String(Math.max(counters.bestDay, best.day?.n ?? 0))} unit={Math.max(counters.bestDay, best.day?.n ?? 0) === 1 ? 'task' : 'tasks'} small="Best day" hint={best.day ? `finished on ${formatDate(best.day.date, { weekday: true })}` : 'finish something to start'} />
          <Best big={String(Math.max(counters.bestWeek, best.week?.n ?? 0))} unit="tasks" small="Best week" hint={best.week ? `finished ${range(best.week.from, addDays(best.week.from, 6))}` : 'any seven days in a row'} />
          <Best big={String(longest)} unit={longest === 1 ? 'day' : 'days'} small="Longest streak" hint="in a row, finishing something" />
          <Best big={String(counters.finished)} unit={counters.finished === 1 ? 'task' : 'tasks'} small="Finished in total" hint="100 earns an achievement" />
        </div>

        <section>
          <div className="mb-2 flex items-baseline gap-2">
            <h3 className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">Achievements</h3>
            <span className="text-xs text-ink-soft">
              <b className="font-medium text-lilac-700">{count}</b> of {ordinary.length}
            </span>
            <span className="ml-auto text-[0.7rem] italic text-ink-faint">Tap one to read it</span>
          </div>
          <div className="space-y-3">
            {GROUPS.map((g) => {
              const all = ordinary.filter((t) => t.group === g)
              const got = all.filter((t) => earned[t.id]).length
              const shut = closed.includes(g)
              return (
                <div key={g}>
                  <button type="button" onClick={() => toggle(g)} aria-expanded={!shut} className="flex w-full items-center gap-2 rounded-xl py-1 text-left transition hover:bg-white/40">
                    <span className={`grid shrink-0 place-items-center text-ink-faint transition-transform duration-200 ${shut ? '' : 'rotate-90'}`}>
                      <IconChevron size={16} />
                    </span>
                    <span className="font-display text-xl italic leading-tight text-ink">{g}</span>
                    <span className="text-xs text-ink-soft">
                      <b className="font-medium text-lilac-700">{got}</b> of {all.length}
                    </span>
                    <span className="hidden min-w-0 truncate text-[0.7rem] text-ink-faint sm:inline">{GROUP_NOTE[g]}</span>
                  </button>
                  {shut ? (
                    // closed: just the flowers, no names (earned in colour, the rest faint), to see the count at a glance
                    <div className="mt-1 flex flex-wrap gap-1 pl-6" aria-hidden>
                      {all.map((t) => (
                        <span key={t.id} className={earned[t.id] ? '' : 'opacity-30 grayscale'}>
                          <Flower hue={earned[t.id] ? t.hue : 285} shape={t.shape} size={22} />
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-1 grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {all.map((t) => (
                        <Tile key={t.id} t={t} earned={earned[t.id]} result={results.get(t.id)} onOpen={() => setOpen(t.id)} />
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
            <div>
              <div className="mb-1 flex items-baseline gap-2 py-1">
                <span className="font-display text-xl italic leading-tight text-ink">Secrets</span>
                <span className="text-xs text-ink-soft">{foundSecrets.length ? `${foundSecrets.length} found` : 'none found yet'}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {foundSecrets.map((t) => (
                  <Tile key={t.id} t={t} earned={earned[t.id]} onOpen={() => setOpen(t.id)} />
                ))}
                <SecretTile onOpen={() => setOpen('__secret')} />
              </div>
            </div>
          </div>
        </section>
        <AchievementCard id={openId} earned={earned} result={openId ? results.get(openId) : undefined} onClose={() => setOpen(null)} />
      </div>
    </ScrollFade>
  )
}

export type { Achievement }
