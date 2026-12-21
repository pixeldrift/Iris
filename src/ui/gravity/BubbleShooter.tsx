import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as sound from '../../audio/engine'
import { satOf } from '../../core/color'
import { addRow, centre, coloursOn, fly, isCleared, isLost, land, levelSpec, loseRowFor, BIG_R, colourOf, isBigCell, makeGrid, points, ROW_H, widthOf, type Flight, type Grid, type LevelSpec } from '../../core/bubbleshot'
import { useStore } from '../../state/store'
import { isLocked } from '../../core/playlimit'
import { usePlayLimit } from '../pond/usePlayLimit'
import type { Phase } from '../pond/usePopGame'
import { colorVars } from '../taskColor'
import { WaterRipples, type WaterHandle } from '../WaterRipples'

/** The play field in bubble radii: the ceiling at the top, the dividing line below the last row, the launcher under it. */
/**
 * The play field for a board `cols` wide, in bubble radii: the ceiling at the top, a light line under the last row (`loseRow` rows down),
 * and the launcher just under it, so the launcher takes little of the field.
 */
function layoutOf(cols: number, loseRow: number) {
  const width = widthOf(cols)
  const lineY = 1 + (loseRow - 1) * ROW_H + 1.3
  const launch = { x: width / 2, y: lineY + 1.1 }
  return { cols, loseRow, width, lineY, launch, next: { x: width / 2 - 5, y: launch.y + 0.25 }, height: launch.y + 1.5 }
}
type Layout = ReturnType<typeof layoutOf>
const MIN_ANGLE = (12 * Math.PI) / 180
const SPEED = 55 // radii per second
const STAGGER = 45 // ms per radius from where the shot hit
const OLD_BEST_KEY = 'lilac-bubble-best' // (where it was kept before it moved in with the saved data)
/** The first levels are free play; the play allowance (and so the breaks) counts from the level after these. */
const INTRO_LEVELS = 3
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A bubble in a launcher slot: its id stays as it moves from "next" to "ready" so it can hop there. */
interface Slot {
  id: number
  colour: number
}
interface Fx {
  id: number
  x: number
  y: number
  hue: number
  /** popped (swells and goes) or loosened (drifts up and away) */
  float: boolean
  /** radii, for a big bubble */
  size?: number
  delay: number
  dx: number
  dy: number
}
interface Shot {
  flight: Flight
  colour: number
  d: number
  len: number
  lens: number[]
}
interface View {
  grid: Grid
  /** how many rows have been added at the top: the key of a row is its index less this, so the rest keep their identity as they move down */
  base: number
  cur: Slot
  next: Slot
  flying: boolean
  fx: Fx[]
  /** the cell just landed in (it arrives by flying, so it does not grow in), and where, for the jiggle */
  landed: string | null
  impact: { id: number; x: number; y: number; strength: number } | null
}

interface DotOpts {
  inner?: string
  delay?: number
  scale?: number
  cell?: boolean
  bid?: number
  /** the bubble's radius in radii (a big bubble) */
  size?: number
  style?: React.CSSProperties
}

/**
 * A bubble exactly like the task bubbles elsewhere (the same .pad look). The outer box is placed (and glides when moved, with a little
 * overshoot, so it feels loose); the inner one grows in or goes. How it arrives is fixed when it first appears: a bubble that has been
 * there a while must never grow in again. `x`/`y` are in radii.
 */
function Dot({ x, y, hue, geo, o }: { x: number; y: number; hue: number; geo: { u: number; ox: number; oy: number }; o: DotOpts }) {
  const [entrance] = useState({ inner: o.inner ?? '', delay: o.delay ?? 0 })
  const d = geo.u * 2 * 0.96 * (o.size ?? 1)
  return (
    <div
      aria-hidden
      data-cell={o.cell ? '' : undefined}
      data-bid={o.bid}
      data-x={x}
      data-y={y}
      className="pointer-events-none absolute left-0 top-0"
      style={{ width: d, height: d, transform: `translate(${geo.ox + x * geo.u - d / 2}px, ${geo.oy + y * geo.u - d / 2}px) scale(${o.scale ?? 1})`, transition: 'transform 520ms cubic-bezier(0.3, 1.5, 0.5, 1)' }}
    >
      <div className={`pad h-full w-full rounded-full ${entrance.inner}`} style={{ ...colorVars(hue, 1), animationDelay: `${entrance.delay}ms`, ...o.style }} />
    </div>
  )
}

const clampAngle = (a: number) => Math.min(Math.PI - MIN_ANGLE, Math.max(MIN_ANGLE, a))

/**
 * Gravity's game: a bubble shooter. Drag anywhere to aim (a dotted guide shows the way, bounces included) and let go to fire;
 * drag back down onto the launcher and let go to cancel. Three or more of a colour pop (a ripple out from the hit), and what hangs
 * from them drifts up and away. The rest of the cluster jiggles when hit. Every few shots that pop nothing, the ceiling comes down.
 */
export function BubbleShooter({ palette, onClose }: { palette: number[]; onClose: () => void }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const field = useRef<HTMLDivElement>(null)
  const water = useRef<WaterHandle>(null)
  const geoRef = useRef({ u: 1, ox: 0, oy: 0 })
  const shotEl = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'idle' | 'play' | 'over'>('idle')
  const [score, setScore] = useState(0)
  const mixedOn = useStore((st) => st.settings.bubbleMixed)
  const setMixed = (on: boolean) => useStore.getState().setSetting('bubbleMixed', on)
  const [playingMixed, setPlayingMixed] = useState(false)
  const best = useStore((st) => (playingMixed ? st.settings.bubbleMixedBest : st.settings.bubbleBest))
  // a best score kept by the first version moves in with the saved data
  useEffect(() => {
    try {
      useStore.getState().setBubbleBest(Number(localStorage.getItem(OLD_BEST_KEY)) || 0)
    } catch {
      /* nothing to move */
    }
  }, [])
  const [announce, setAnnounce] = useState('')
  const [level, setLevel] = useState(1)
  const progress = useStore((st) => st.settings.bubbleProgress)
  const setProgress = useStore((st) => st.setBubbleProgress)
  const [gamePhase, setGamePhase] = useState<Phase>('idle')
  // the same play allowance and breaks as the pop game, counted once the intro levels are past
  const limit = usePlayLimit({ mode: phase === 'play' && level > INTRO_LEVELS ? 'game' : 'off', gamePhase, onStop: () => {} })
  const [, tick] = useState(0)
  useEffect(() => {
    if (!limit.locked) return
    const t = window.setInterval(() => tick((n) => n + 1), 5000)
    return () => window.clearInterval(t)
  }, [limit.locked])
  const [banner, setBanner] = useState<{ text: string; key: number; top: number } | null>(null)
  const [geo, setGeo] = useState({ u: 1, ox: 0, oy: 0 })
  const spec1 = levelSpec(1, 5)
  const [, setCols] = useState(spec1.cols)
  const L = useRef<Layout>(layoutOf(spec1.cols, loseRowFor(spec1.cols)))
  const sizeRef = useRef<() => void>(() => {})
  const serial = useRef(0)
  const delays = useRef(new Map<string, number>())
  const slot = (colour: number): Slot => ({ id: ++serial.current, colour })
  const [view, setView] = useState<View>(() => ({ grid: { rows: [], off: 0, cols: 6 }, base: 0, cur: slot(0), next: slot(0), flying: false, fx: [], landed: null, impact: null }))
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms))

  const g = useRef({
    grid: { rows: [], off: 0, cols: 6 } as Grid,
    missLimit: 8,
    base: 0,
    cur: { id: 0, colour: 0 } as Slot,
    next: { id: 0, colour: 0 } as Slot,
    shot: null as Shot | null,
    misses: 0,
    score: 0,
    level: 1,
    phase: 'idle' as 'idle' | 'play' | 'between' | 'over',
    angle: Math.PI / 2,
    aiming: false,
    guide: null as Flight | null,
    cancel: false,
    mixed: false,
    dirty: true,
  }).current
  const colours = Math.max(3, Math.min(palette.length, 5))
  const hueOf = (c: number) => palette[c % palette.length] ?? 285

  const pick = () => {
    const on = coloursOn(g.grid)
    return on.length ? on[Math.floor(Math.random() * on.length)] : 0
  }
  const aim = (a: number) => {
    g.angle = clampAngle(a)
    g.dirty = true
    g.guide = g.shot || g.phase !== 'play' ? null : fly(g.grid, L.current.launch.x, L.current.launch.y, g.angle)
  }
  const sync = (extra: Partial<View> = {}) => setView((v) => ({ ...v, grid: g.grid, base: g.base, cur: g.cur, next: g.next, flying: !!g.shot, ...extra }))
  const addFx = (list: Omit<Fx, 'id'>[]) => {
    const made = list.map((f) => ({ ...f, id: ++serial.current }))
    setView((v) => ({ ...v, fx: [...v.fx, ...made] }))
    later(() => setView((v) => ({ ...v, fx: v.fx.filter((f) => !made.some((m) => m.id === f.id)) })), 3400)
  }
  /** One ripple on the water under the bubbles, at a spot in the field (radii): a match makes one, bigger for more bubbles; a new level one. */
  const ripple = (x: number, y: number, strength: number, size: number) => {
    const { u, ox, oy } = geoRef.current
    if (!calm()) water.current?.ripple(ox + x * u, oy + y * u, { hw: size * u, hh: size * u, strength })
  }
  /** a board arriving: every bubble grows in with a little random stagger (the way the pop game's bubbles arrive) */
  const fill = (spec: LevelSpec) => {
    delays.current.clear()
    L.current = layoutOf(spec.cols, loseRowFor(spec.cols))
    setCols(spec.cols)
    g.missLimit = spec.misses
    g.grid = makeGrid(spec.rows, spec.colours, Math.random, spec.cols, undefined, spec.bigs)
    g.grid.loseRow = undefined
    g.base = 0
    g.misses = 0
    g.shot = null
    g.cur = slot(pick())
    g.next = slot(pick())
    sync({ landed: null, impact: null })
    sizeRef.current()
  }

  const start = useCallback((resume = false) => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    const saved = resume ? useStore.getState().settings.bubbleProgress : null
    g.mixed = saved ? !!saved.mixed : useStore.getState().settings.bubbleMixed
    setPlayingMixed(g.mixed)
    g.level = saved?.level ?? 1
    setLevel(g.level)
    g.score = saved?.score ?? 0
    g.phase = 'play'
    if (!saved) setProgress(null)
    setBanner(null)
    setView((v) => ({ ...v, fx: [] }))
    fill(levelSpec(g.level, colours, g.mixed))
    setScore(g.score)
    setPhase('play')
    setGamePhase('play')
    setAnnounce(saved ? `Back at level ${g.level}` : 'Game started')
    aim(Math.PI / 2)
  }, [colours]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Keep the best score on this device the moment it is beaten (not only when a game ends: leaving partway counts). */
  const bank = () => useStore.getState().setBubbleBest(g.score, g.mixed)
  const end = () => {
    g.phase = 'over'
    g.guide = null
    bank()
    setProgress(null)
    setGamePhase('over')
    setPhase('over')
    sound.buzz()
  }

  const fire = () => {
    if (g.phase !== 'play' || g.shot) return
    const flight = fly(g.grid, L.current.launch.x, L.current.launch.y, g.angle)
    const lens: number[] = [0]
    for (let i = 1; i < flight.path.length; i++) lens.push(lens[i - 1] + Math.hypot(flight.path[i].x - flight.path[i - 1].x, flight.path[i].y - flight.path[i - 1].y))
    g.shot = { flight, colour: g.cur.colour, d: 0, len: lens[lens.length - 1], lens }
    g.guide = null
    g.dirty = true
    sound.blip(g.cur.colour)
    // the next bubble hops up to the ready place as a new one grows in to wait
    g.cur = g.next
    g.next = slot(pick())
    sync()
  }

  const settle = (s: Shot) => {
    const before = g.grid
    const baseBefore = g.base
    const { grid, popped, dropped, shrunk, droppedBigs } = land(before, s.flight.cell, s.colour)
    g.grid = grid
    const hit = centre(s.flight.cell.r, s.flight.cell.c, grid.off)
    const far = (c: { r: number; c: number }) => Math.hypot(centre(c.r, c.c, grid.off).x - hit.x, centre(c.r, c.c, grid.off).y - hit.y)
    addFx([
      ...popped.map((c) => ({ ...centre(c.r, c.c, grid.off), hue: hueOf(s.colour), float: false, delay: far(c) * STAGGER, dx: 0, dy: 0 })),
      // a big bubble that was hit swells and goes as the small one it leaves grows in
      ...shrunk.map(({ from }) => ({ ...centre(from.r, from.c, grid.off), hue: hueOf(colourOf(before.rows[from.r][from.c]!)), float: false, size: BIG_R, delay: far(from) * STAGGER, dx: 0, dy: 0 })),
      ...dropped.map((c) => ({ ...centre(c.r, c.c, grid.off), hue: hueOf(colourOf(before.rows[c.r]?.[c.c] ?? s.colour)), float: true, delay: 250 + far(c) * STAGGER * 0.6 + Math.random() * 200, dx: (Math.random() - 0.5) * 3, dy: -(4 + Math.random() * 3) })),
      ...droppedBigs.map((c) => ({ ...centre(c.r, c.c, grid.off), hue: hueOf(colourOf(before.rows[c.r][c.c]!)), float: true, size: BIG_R, delay: 250 + far(c) * STAGGER * 0.6, dx: (Math.random() - 0.5) * 3, dy: -(4 + Math.random() * 3) })),
    ])
    if (!popped.length) sound.stick()
    if (popped.length) {
      g.score += points(popped.length + shrunk.length * 3, dropped.length + droppedBigs.length * 5)
      g.misses = Math.max(0, g.misses - 2) // (a match eases the pressure, it does not clear it)
      ripple(hit.x, hit.y, 0.45 + 0.08 * Math.min(popped.length, 6), 1 + Math.sqrt(popped.length))
      popped.slice(0, 6).forEach((c, i) => later(() => sound.pop(), far(c) * STAGGER + i * 20))
      dropped.slice(0, 3).forEach((c, i) => later(() => sound.spawn(), 300 + far(c) * STAGGER * 0.6 + i * 140))
      setAnnounce(`${popped.length} popped${dropped.length ? `, ${dropped.length} floated away` : ''}`)
    } else if (++g.misses >= g.missLimit) {
      g.misses = 0
      g.grid = addRow(g.grid, Math.max(1, coloursOn(g.grid).length || 1))
      g.base++
      setAnnounce('The ceiling came down')
    }
    setScore(g.score)
    bank()
    const landed = `${s.flight.cell.r - baseBefore}:${s.flight.cell.c}`
    sync({ landed: popped.length ? null : landed, impact: { id: ++serial.current, x: hit.x, y: hit.y, strength: popped.length ? 0.55 : 1 } })
    if (isCleared(g.grid)) {
      // a pause, the level's name, then the next board grows in
      g.phase = 'between'
      g.guide = null
      g.score += 500
      g.level++
      setScore(g.score)
      bank()
      setProgress({ level: g.level, score: g.score, mixed: g.mixed }) // (where to come back to)
      setGamePhase('over') // (the play allowance, if it has run out, ends the game here)
      setAnnounce(`Level ${g.level}`)
      later(() => {
        if (isLocked(useStore.getState().settings.playGate, Date.now())) {
          // a break: the next level waits, saved
          g.phase = 'idle'
          setView((v) => ({ ...v, grid: { rows: [], off: 0, cols: v.grid.cols }, flying: false }))
          setGamePhase('idle')
          return setPhase('idle')
        }
        setGamePhase('play')
        setLevel(g.level)
        const spec = levelSpec(g.level, colours, g.mixed)
        const r = wrap.current?.getBoundingClientRect()
        const lay = layoutOf(spec.cols, loseRowFor(spec.cols))
        const u = r ? Math.min(r.width / lay.width, r.height / lay.height) : geoRef.current.u
        setBanner({ text: `Level ${g.level}`, key: Date.now(), top: (0.2 + 1 + spec.rows * ROW_H + 1.5) * u })
        later(() => {
          fill(spec)
          ripple(widthOf(spec.cols) / 2, 1 + spec.rows * ROW_H * 0.5, 0.6, 3)
          g.phase = 'play'
          aim(g.angle)
        }, 1000)
        later(() => setBanner(null), 2000)
      }, 700)
      return
    }
    if (isLost(g.grid)) return end()
    const on = coloursOn(g.grid)
    if (!on.includes(g.cur.colour)) g.cur = { ...g.cur, colour: pick() }
    if (!on.includes(g.next.colour)) g.next = { ...g.next, colour: pick() }
    sync()
    aim(g.angle)
  }

  // the cluster gives a little where it was hit: nearer bubbles move more, away from the impact, and spring back
  useLayoutEffect(() => {
    const hit = view.impact
    const box = field.current
    if (!hit || !box || calm()) return
    box.querySelectorAll<HTMLElement>('[data-cell]').forEach((el) => {
      const x = Number(el.dataset.x)
      const y = Number(el.dataset.y)
      const d = Math.hypot(x - hit.x, y - hit.y)
      if (d > 11) return
      const amp = (hit.strength * 0.7 * geo.u) / (1 + d * 0.5)
      const ux = d < 0.01 ? 0 : (x - hit.x) / d
      const uy = d < 0.01 ? 0 : (y - hit.y) / d
      el.animate(
        [
          { translate: '0 0' },
          { translate: `${ux * amp}px ${uy * amp}px`, offset: 0.25 },
          { translate: `${-ux * amp * 0.45}px ${-uy * amp * 0.45}px`, offset: 0.55 },
          { translate: `${ux * amp * 0.15}px ${uy * amp * 0.15}px`, offset: 0.8 },
          { translate: '0 0' },
        ],
        { duration: 760, delay: d * 26, easing: 'ease-out' },
      )
    })
  }, [view.impact?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // the bubble that becomes the ready one hops into place
  const hopped = useRef(0)
  useLayoutEffect(() => {
    if (!hopped.current) return void (hopped.current = view.cur.id)
    if (hopped.current === view.cur.id || !view.flying || calm()) return
    hopped.current = view.cur.id
    field.current?.querySelector<HTMLElement>(`[data-bid="${view.cur.id}"]`)?.animate([{ translate: '0 0' }, { translate: `0 ${-geo.u * 1.6}px`, offset: 0.4 }, { translate: '0 0' }], { duration: 480, easing: 'ease-out' })
  }, [view.cur.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // the game loop
  useEffect(() => {
    const cv = canvas.current
    const box = wrap.current
    if (!cv || !box) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    let raf = 0
    let last = performance.now()
    let w = 0
    let h = 0
    let u = 1
    let ox = 0
    let oy = 0
    const size = () => {
      const r = box.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      w = r.width
      h = r.height
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // the bubbles are as big as the width and the usual number of rows allow; a taller screen gets more rows (the line moves down), not smaller bubbles
      const cols = L.current.cols
      const base = layoutOf(cols, loseRowFor(cols))
      u = Math.min(w / base.width, h / base.height)
      const extra = Math.max(0, Math.floor((h / u - base.height) / ROW_H))
      const lay = layoutOf(cols, loseRowFor(cols) + extra)
      if (lay.loseRow !== L.current.loseRow) g.grid = { ...g.grid, loseRow: lay.loseRow }
      L.current = lay
      ox = (w - lay.width * u) / 2
      oy = u * 0.2 // (the bubbles start right under the score)
      geoRef.current = { u, ox, oy }
      g.dirty = true
      setGeo({ u, ox, oy })
    }
    size()
    sizeRef.current = size
    const ro = new ResizeObserver(size)
    ro.observe(box)

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const s = g.shot
      const el = shotEl.current
      if (s) {
        s.d += SPEED * dt
        if (s.d >= s.len) {
          g.shot = null
          if (el) el.style.opacity = '0'
          settle(s)
        } else if (el) {
          let i = 1
          while (i < s.lens.length - 1 && s.lens[i] < s.d) i++
          const a = s.flight.path[i - 1]
          const b = s.flight.path[i]
          const k = s.lens[i] === s.lens[i - 1] ? 1 : Math.min(1, Math.max(0, (s.d - s.lens[i - 1]) / (s.lens[i] - s.lens[i - 1])))
          const x = a.x + (b.x - a.x) * k
          const y = a.y + (b.y - a.y) * k
          el.style.opacity = '1'
          el.style.transform = `translate(${ox + (x - 1) * u}px, ${oy + (y - 1) * u}px)`
          el.style.setProperty('--h', String(Math.max(0, hueOf(s.colour))))
          el.style.setProperty('--s', String(satOf(hueOf(s.colour))))
        }
      }
      if (!g.dirty && !g.shot) {
        raf = requestAnimationFrame(frame)
        return
      }
      g.dirty = false
      ctx.clearRect(0, 0, w, h)
      ctx.setLineDash([])
      if (g.phase === 'play' && g.guide && !g.shot) {
        ctx.strokeStyle = g.cancel ? 'rgba(120,100,160,0.12)' : 'rgba(110,80,170,0.32)'
        ctx.lineWidth = Math.max(2, u * 0.16)
        ctx.setLineDash([u * 0.1, u * 0.7])
        ctx.lineCap = 'round'
        ctx.beginPath()
        g.guide.path.forEach((p, i) => (i ? ctx.lineTo(ox + p.x * u, oy + p.y * u) : ctx.moveTo(ox + p.x * u, oy + p.y * u)))
        ctx.stroke()
      }
      ctx.setLineDash([])
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    // aiming: where the pointer is, relative to the launcher; letting go near (or below) it cancels
    const place = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect()
      const x = (e.clientX - r.left - ox) / u
      const y = (e.clientY - r.top - oy) / u
      const lp = L.current.launch
      g.cancel = y > lp.y - 1.5 && Math.hypot(x - lp.x, y - lp.y) < 4
      if (!g.cancel) aim(Math.atan2(lp.y - y, x - lp.x))
    }
    const down = (e: PointerEvent) => {
      if (g.phase !== 'play' || g.shot) return
      g.aiming = true
      cv.setPointerCapture(e.pointerId)
      place(e)
    }
    const move = (e: PointerEvent) => g.aiming && place(e)
    const up = (e: PointerEvent) => {
      if (!g.aiming) return
      g.aiming = false
      place(e)
      if (!g.cancel) fire()
      g.cancel = false
    }
    const cancel = () => {
      g.aiming = false
      g.cancel = false
    }
    cv.addEventListener('pointerdown', down)
    cv.addEventListener('pointermove', move)
    cv.addEventListener('pointerup', up)
    cv.addEventListener('pointercancel', cancel)
    return () => {
      cancelAnimationFrame(raf)
      bank()
      ro.disconnect()
      timers.current.forEach(clearTimeout)
      cv.removeEventListener('pointerdown', down)
      cv.removeEventListener('pointermove', move)
      cv.removeEventListener('pointerup', up)
      cv.removeEventListener('pointercancel', cancel)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // keys: left and right turn the launcher, space fires, Escape leaves
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose()
      if (g.phase !== 'play') return
      if (e.key === 'ArrowLeft') (e.preventDefault(), aim(g.angle + 0.05))
      else if (e.key === 'ArrowRight') (e.preventDefault(), aim(g.angle - 0.05))
      else if (e.key === ' ' || e.key === 'Enter') (e.preventDefault(), fire())
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose]) // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * A bubble exactly like the task bubbles elsewhere (the same .pad look). The outer box is placed (and glides when moved, with a little
   * overshoot, so it feels loose); the inner one grows in or goes. `x`/`y` are in radii.
   */
  const dot = (key: string | number, x: number, y: number, hue: number, o: DotOpts = {}) => <Dot key={key} x={x} y={y} hue={hue} geo={geo} o={o} />
  const delayFor = (key: string) => {
    let d = delays.current.get(key)
    if (d === undefined) delays.current.set(key, (d = Math.random() * 650))
    return d
  }

  const panel = 'glass pointer-events-auto rounded-2xl !bg-white/95'
  const rowKey = (r: number) => r - view.base
  return (
    <div data-ui data-bubble-game role="dialog" aria-label="Bubble Shoot" className={`absolute inset-0 z-30 flex flex-col transition-colors duration-700 ${phase === 'idle' ? 'bg-white/80' : 'bg-white'}`}>
      <div className="flex items-start justify-between px-4 pt-3 text-ink-soft">
        <span className="flex items-baseline gap-4 whitespace-nowrap tabular-nums" role="status">
          <span className="text-xs">
            score <b className="font-display text-3xl font-bold leading-none text-lilac-600">{score}</b>
          </span>
          <span className="text-xs">
            level <b className="font-display text-xl font-bold leading-none text-lilac-600">{level}</b>
          </span>
          <span className="text-[0.65rem] text-ink-faint">
            best <b className="font-display text-sm font-bold text-lilac-500">{Math.max(best, score)}</b>
          </span>
        </span>
        <button type="button" onClick={onClose} aria-label="Leave the game" className="grid h-8 w-8 place-items-center rounded-full text-ink-faint hover:bg-white/70 hover:text-ink">
          ✕
        </button>
      </div>
      <div ref={wrap} className="relative min-h-0 flex-1">
        {/* the line the bubbles must stay above: light and slightly soft */}
        <div aria-hidden className="pointer-events-none absolute rounded-full" style={{ left: geo.ox, width: L.current.width * geo.u, top: geo.oy + L.current.lineY * geo.u - 1, height: 2, background: 'rgba(120,100,160,0.3)', filter: 'blur(1px)' }} />
        <WaterRipples ref={water} className="pointer-events-none absolute inset-0" />
        <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-none" aria-label="Game board: drag to aim, let go to fire. Arrow keys turn, space fires." />
        <div ref={field} className="pointer-events-none absolute inset-0 overflow-hidden">
          {view.grid.rows.flatMap((row, r) =>
            row.map((v, c) => {
              if (v === null) return null
              if (isBigCell(v)) {
                // a big bubble is drawn once, at its middle cell (the six around it are only where it sits)
                if (!view.grid.bigs?.some((b) => b.r === r && b.c === c)) return null
                const bp = centre(r, c, view.grid.off)
                const bk = `big${rowKey(r)}:${c}`
                return dot(bk, bp.x, bp.y, hueOf(colourOf(v)), { cell: true, size: BIG_R, inner: view.landed === bk ? '' : 'bubble-in', delay: delayFor(bk) })
              }
              const key = `${rowKey(r)}:${c}`
              const p = centre(r, c, view.grid.off)
              const arrived = view.landed === key
              return dot(key, p.x, p.y, hueOf(v), { cell: true, inner: arrived ? '' : 'bubble-in', delay: arrived ? 0 : delayFor(key) })
            }),
          )}
          {view.fx.map((f) => dot(`fx${f.id}`, f.x, f.y, f.hue, { size: f.size, inner: f.float ? 'bubble-float' : 'bubble-pop', delay: f.delay, style: f.float ? ({ '--dx': `${f.dx * geo.u}px`, '--dy': `${f.dy * geo.u}px` } as React.CSSProperties) : undefined }))}
          {phase === 'play' && dot(`b${view.cur.id}`, L.current.launch.x, L.current.launch.y, hueOf(view.cur.colour), { bid: view.cur.id, inner: 'bubble-in' })}
          {phase === 'play' && dot(`b${view.next.id}`, L.current.next.x, L.current.next.y, hueOf(view.next.colour), { bid: view.next.id, scale: 0.62, inner: 'bubble-in' })}
          {phase === 'play' && (
            <span className="absolute -translate-x-1/2 text-[0.65rem] leading-none text-ink-faint" style={{ left: geo.ox + L.current.next.x * geo.u, top: geo.oy + (L.current.next.y + 0.75) * geo.u + 4 }}>
              next
            </span>
          )}
          <div ref={shotEl} aria-hidden className="pad absolute left-0 top-0 rounded-full" style={{ ...colorVars(285, 1), width: geo.u * 2 * 0.96, height: geo.u * 2 * 0.96, opacity: 0 }} />
        </div>
        {banner && (
          <div key={banner.key} style={{ top: banner.top }} className="all-cleared pointer-events-none absolute inset-x-0 text-center font-display text-5xl italic leading-tight text-lilac-700/80" aria-hidden>
            {banner.text}
          </div>
        )}
        {phase !== 'play' && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-4">
            <div className={`${panel} flex w-fit max-w-[min(100%,22rem)] flex-col items-center gap-3 px-6 py-4 text-center`}>
              <div className="font-display text-xl leading-tight">{phase === 'over' ? 'Game over!' : 'Bubble Shoot'}</div>
              {phase === 'over' ? (
                <div className="flex items-start justify-center gap-7">
                  {(
                    [
                      ['score', score],
                      ['best', best],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <div className="font-display text-4xl leading-none text-lilac-600 tabular-nums">{v}</div>
                      <div className="mt-1 text-xs text-ink-soft">{k}</div>
                    </div>
                  ))}
                </div>
              ) : limit.breakText || progress ? null : (
                <p className="text-xs text-ink-soft">Drag to aim, let go to fire. Match three or more of a colour to pop them. Drag back down onto the launcher to cancel a shot.</p>
              )}
              {limit.breakText ? (
                <>
                  <p className="max-w-[17rem] font-display text-base italic leading-snug text-lilac-700">{limit.breakText}</p>
                  {progress && <p className="max-w-[17rem] text-xs text-ink-soft">Your game is saved: you’ll pick up at level {progress.level} right where you left off.</p>}
                </>
              ) : (
                <>
                  <label className="pointer-events-auto flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-ink-soft">
                    <input type="checkbox" checked={mixedOn} onChange={(e) => setMixed(e.target.checked)} aria-label="Mixed sizes" style={{ accentColor: 'var(--color-lilac-500)' }} />
                    Mixed sizes <span className="text-ink-faint">(big bubbles shrink when a match touches them)</span>
                  </label>
                <div className="flex items-center gap-2">
                  {phase === 'idle' && progress && (
                    <button type="button" onClick={() => start(true)} className="pointer-events-auto whitespace-nowrap rounded-full bg-lilac-500 px-4 py-1.5 text-sm font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600">
                      Continue at level {progress.level}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => start(false)}
                    className={`pointer-events-auto whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition ${phase === 'idle' && progress ? 'text-lilac-700 hover:bg-white/70' : 'bg-lilac-500 text-white shadow-md shadow-lilac-500/30 hover:bg-lilac-600'}`}
                  >
                    {phase === 'over' ? 'Play again' : progress && phase === 'idle' ? 'New game' : 'Play'}
                  </button>
                </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
    </div>
  )
}
