import { useRef, useState } from 'react'
import { arcMeasure, useSlide } from './progressSlide'
import { contactLink, detectContactIntent } from '../core/people'
import { mapsUrl } from '../core/place'
import { openPerson } from './PeopleDialogs'
import { useGroupLook } from './taskColor'
import type { Task } from '../core/types'
import { useStore } from '../state/store'
import { IconBell, IconChat, IconMail, IconPerson, IconPhone, IconPin, IconRepeat, KindIcon } from './icons'
import { countOf, hasProgress, progressOf } from '../core/progress'
import { isDoneNow } from '../core/recurrence'
import { DoneButton, TallyIncrement } from './shared'

/**
 * What every bubble carries, laid out in fixed zones (like an old LCD watch), whatever is switched on:
 * - top: the type icon (a little bigger), the repeat mark to its left and the reminder bell to its right: both are status, not taps
 * - left rim: a location pin and a person mark: both mean "tagged with", and open the place / the contact when tapped
 * - right rim: the item's other groups, as small dots following the curve of the edge
 * - lower corners: the call / email / message button on the left, the count with its + on the right
 * - bottom centre: the check circle, large and low; under it, the progress arc
 * Small bubbles drop things in order: group dots, the action button, then the pin and person, then the repeat mark. It is laid out
 * for radius `r` and scales with the bubble's `--r` variable if that changes while it is being dragged.
 */
export function BubbleChrome({ task, r: radius, floor = 44, hideImageOnlyCheckbox = false }: { task: Task; r: number; minExtras?: number; floor?: number; hideImageOnlyCheckbox?: boolean }) {
  // laid out as if the bubble were at least this big, then scaled down to fit: a small bubble gets a small, still-legible set
  const r = Math.max(radius, floor)
  const person = useStore((s) => s.people.find((p) => task.personIds.includes(p.id) && (p.phone || p.email)))
  const tagged = useStore((s) => s.people.find((p) => task.personIds.includes(p.id)))
  const groups = useGroupLook(task).extras.slice(0, 3)
  // the check circle grows with the bubble and is the biggest thing on it after the title
  const cb = Math.round(Math.max(r >= 44 ? 24 : 18, Math.min(36, r * 0.48)))
  const verb = detectContactIntent(task.title)?.verb
  const link = person && verb ? contactLink(verb, person) : null
  const link_d = Math.round(Math.max(18, cb * 0.68))
  const bell = (task.remindAt !== null && !task.reminded) || (task.dueRemindAt != null && !task.dueReminded) || (task.alerts?.length ?? 0) > 0
  const ti = Math.round(Math.max(14, Math.min(20, r * 0.24)))
  const mark = Math.round(Math.max(10, Math.min(13, r * 0.15)))
  // (the size the bubble really has decides what is dropped, not the size it is laid out at)
  const showDots = radius >= 70
  const showLink = radius >= 60
  const showTags = radius >= 52
  const showRepeat = radius >= 40
  const rim = (deg: number, k: number) => ({ left: r + Math.sin((deg * Math.PI) / 180) * r * k, top: r - Math.cos((deg * Math.PI) / 180) * r * k })
  const tap = 'pointer-events-auto absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center text-lilac-500 transition hover:scale-125 hover:text-lilac-700'
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  const listCount = task.kind === 'list' && !countOf(task) && task.items.length

  return (
    // laid out in a square of its own, 2r across (the size the positions below were worked out for), centred on the bubble and
    // scaled to the bubble's real radius: so everything keeps its place whatever size the bubble is (or is being dragged to)
    <span aria-hidden={false} className="pointer-events-none absolute left-1/2 top-1/2" style={{ width: r * 2, height: r * 2, marginLeft: -r, marginTop: -r, transform: `scale(calc(var(--r, ${radius}) / ${r}))` }}>
      <span title={task.kind} aria-hidden className="absolute left-1/2 top-[5%] -translate-x-1/2 text-lilac-600/75">
        <KindIcon kind={task.kind} size={ti} />
      </span>
      {!!task.repeat && showRepeat && (
        <span title="Repeats" role="img" aria-label="Repeats" className="absolute top-[5.5%] text-lilac-500" style={{ right: `calc(50% + ${ti / 2 + 5}px)` }}>
          <IconRepeat size={mark} />
        </span>
      )}
      {bell && (
        <span title="Reminder set" role="img" aria-label="Reminder set" className="absolute top-[5.5%] text-lilac-500" style={{ left: `calc(50% + ${ti / 2 + 5}px)` }}>
          <IconBell size={mark} />
        </span>
      )}
      {showTags && task.place.trim() && (
        <a
          href={mapsUrl(task.place)}
          target="_blank"
          rel="noreferrer"
          title={task.place}
          aria-label={`At ${task.place}`}
          onPointerDown={stop}
          onClick={stop}
          className={tap}
          style={rim(-58, 0.8)}
        >
          <IconPin size={mark} />
        </a>
      )}
      {showTags && tagged && (
        <button
          type="button"
          title={tagged.name}
          aria-label={`${tagged.name}: contact`}
          onPointerDown={stop}
          onClick={(e) => {
            stop(e)
            openPerson({ id: tagged.id })
          }}
          className={tap}
          style={rim(-80, 0.8)}
        >
          <IconPerson size={mark} />
        </button>
      )}
      {showDots &&
        groups.map((f, i) => (
          <i
            key={f.id}
            title={f.name}
            aria-hidden
            className="group-dot absolute block -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ ...rim(52 + i * 15, 0.86), width: 8, height: 8, ['--dh' as string]: Math.max(0, f.hue), ['--ds' as string]: f.hue < 0 ? 0 : 1 }}
          />
        ))}
      <ProgressArc task={task} r={r} />
      {link && showLink && (
        <a
          href={link.href}
          title={`${link.label} ${person!.name.split(' ')[0]}`}
          aria-label={`${link.label} ${person!.name}`}
          onPointerDown={stop}
          onClick={stop}
          className="pop-in pointer-events-auto absolute bottom-[27%] left-[9%] grid shrink-0 place-items-center rounded-full bg-lilac-500 text-white shadow-md shadow-lilac-500/40 transition hover:scale-110 hover:bg-lilac-600"
          style={{ width: link_d, height: link_d }}
        >
          {link.label === 'Email' ? <IconMail size={9} /> : link.label === 'Text' ? <IconChat size={9} /> : <IconPhone size={9} />}
        </a>
      )}
      {!!listCount && !link && (
        <span title="List" className="absolute bottom-[27%] left-[12%] text-[0.6rem] tabular-nums text-lilac-600">
          {listCount}
        </span>
      )}
      {countOf(task) && <span className="pointer-events-auto absolute bottom-[27%] right-[9%] flex"><TallyIncrement task={task} compact /></span>}
      {!(hideImageOnlyCheckbox && task.image && !task.title.trim()) && (
        <span className="pointer-events-auto absolute bottom-[6%] left-1/2 -translate-x-1/2">
          <DoneButton task={task} size={cb} />
        </span>
      )}
    </span>
  )
}

/**
 * How far along an item is, as a short arc hugging the bottom of the bubble, under the checkbox and almost touching the rim, filling from
 * left to right. (A curve that follows the bubble, not a smile: it is a thin line, the same width all along, with a faint track.) Only
 * for items that have progress (an empty track at 0%), not when done. It is also a mini slider (see `useSlide`).
 */
function ProgressArc({ task, r }: { task: Task; r: number }) {
  const svg = useRef<SVGSVGElement>(null)
  const [sliding, setSliding] = useState<number | null>(null)
  const span = 124 // degrees of rim it covers, centred on the very bottom
  const begin = useSlide(task, () => arcMeasure(svg.current, span), setSliding)
  if (!hasProgress(task.kind) || isDoneNow(task)) return null
  const pct = progressOf(task)
  const sw0 = Math.max(2.5, r * 0.045)
  const sw = sliding !== null ? sw0 * 1.6 : sw0
  const R = r - sw0 / 2 - r * 0.03
  const at = (deg: number) => [r + R * Math.cos((deg * Math.PI) / 180), r + R * Math.sin((deg * Math.PI) / 180)]
  const [lx, ly] = at(90 + span / 2) // the left end (SVG angles run clockwise from 3 o'clock, so the bottom is 90)
  const [rx, ry] = at(90 - span / 2)
  const [px, py] = at(90 + span / 2 - (span * Math.min(100, pct)) / 100)
  return (
    <svg ref={svg} aria-hidden width={r * 2} height={r * 2} viewBox={`0 0 ${r * 2} ${r * 2}`} className="pointer-events-none absolute left-0 top-0 overflow-visible">
      <path d={`M${lx},${ly} A${R},${R} 0 0 0 ${rx},${ry}`} fill="none" style={{ stroke: 'hsla(var(--h, 285), calc(50% * var(--s, 1)), 62%, 0.22)' }} strokeWidth={sw} strokeLinecap="round" />
      {pct > 0 && <path d={`M${lx},${ly} A${R},${R} 0 0 0 ${px},${py}`} fill="none" style={{ stroke: 'hsl(var(--h, 285), calc(58% * var(--s, 1)), 58%)' }} strokeWidth={sw} strokeLinecap="round" />}
      {/* the grab strip: a thin band over the arc, the only place a press can start a slide */}
      {begin && <path data-progress-grab d={`M${lx},${ly} A${R},${R} 0 0 0 ${rx},${ry}`} fill="none" stroke="transparent" strokeWidth={Math.max(24, sw0 + 16)} strokeLinecap="butt" style={{ pointerEvents: 'stroke', cursor: 'grab' }} onPointerDown={begin} />}
    </svg>
  )
}
