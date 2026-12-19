import { useCallback, useEffect, useRef, useState } from 'react'
import { satOf } from '../../core/color'
import { colorVars } from '../taskColor'
import * as sound from '../../audio/engine'
import { addRow, centre, coloursOn, fly, isCleared, isLost, land, LOSE_ROW, makeGrid, MISSES_PER_ROW, points, ROW_H, WIDTH, type Flight, type Grid } from '../../core/bubbleshot'

/** The play field in bubble radii: the ceiling at the top, the launcher below the lose line. */
const LAUNCH = { x: WIDTH / 2, y: 1 + (LOSE_ROW + 1) * ROW_H + 2.2 }
const HEIGHT = LAUNCH.y + 2
const MIN_ANGLE = (12 * Math.PI) / 180
const SPEED = 55 // radii per second
const BEST_KEY = 'lilac-bubble-best'

const readBest = () => {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0
  } catch {
    return 0
  }
}

interface Fx {
  id: number
  x: number
  y: number
  hue: number
  fall: boolean
}
interface Shot {
  flight: Flight
  colour: number
  /** distance flown, and the total */
  d: number
  len: number
  lens: number[]
}

const clampAngle = (a: number) => Math.min(Math.PI - MIN_ANGLE, Math.max(MIN_ANGLE, a))

/**
 * Gravity's game: a bubble shooter. Drag anywhere to aim (a dotted guide shows the way, bounces included) and let go to fire;
 * drag back down onto the launcher and let go to cancel. Three or more of a colour pop, and what hangs from them falls.
 * Every few shots that pop nothing, the ceiling comes down a row. The colours are the commonest groups among the bubbles.
 */
export function BubbleShooter({ palette, onClose }: { palette: number[]; onClose: () => void }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [phase, setPhase] = useState<'idle' | 'play' | 'over'>('idle')
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(readBest)
  const [announce, setAnnounce] = useState('')
  // what is drawn as real task bubbles (DOM, so they look exactly like the ones elsewhere): the grid, the launcher's two, and the pops and falls
  const [geo, setGeo] = useState({ u: 1, ox: 0, oy: 0 })
  const [view, setView] = useState({ grid: { rows: [], off: 0 } as Grid, cur: 0, next: 0, fx: [] as Fx[], flying: false })
  const shotEl = useRef<HTMLDivElement>(null)
  const fxId = useRef(0)
  const g = useRef({
    grid: { rows: [], off: 0 } as Grid,
    cur: 0,
    next: 0,
    shot: null as Shot | null,
    misses: 0,
    score: 0,
    level: 1,
    phase: 'idle' as 'idle' | 'play' | 'over',
    angle: Math.PI / 2,
    aiming: false,
    guide: null as Flight | null,
    cancel: false,
    lost: false,
  }).current
  const colours = Math.max(3, Math.min(palette.length, 5))
  const sync = (flying = !!g.shot) => setView((v) => ({ ...v, grid: g.grid, cur: g.cur, next: g.next, flying }))
  const addFx = (list: Omit<Fx, 'id'>[]) => {
    const made = list.map((f) => ({ ...f, id: ++fxId.current }))
    setView((v) => ({ ...v, fx: [...v.fx, ...made] }))
    window.setTimeout(() => setView((v) => ({ ...v, fx: v.fx.filter((f) => !made.some((m) => m.id === f.id)) })), 1300)
  }
  const hueOf = (c: number) => palette[c % palette.length] ?? 285

  const pick = () => {
    const on = coloursOn(g.grid)
    return on.length ? on[Math.floor(Math.random() * on.length)] : 0
  }
  const aim = (a: number) => {
    g.angle = clampAngle(a)
    g.guide = g.shot || g.phase !== 'play' ? null : fly(g.grid, LAUNCH.x, LAUNCH.y, g.angle)
  }

  const start = useCallback(() => {
    g.level = 1
    g.grid = makeGrid(5, Math.min(colours, 3))
    g.score = 0
    g.misses = 0
    g.shot = null
    g.lost = false
    g.cur = pick()
    g.next = pick()
    g.phase = 'play'
    setView((v) => ({ ...v, fx: [] }))
    sync(false)
    setScore(0)
    setPhase('play')
    setAnnounce('Game started')
    aim(Math.PI / 2)
  }, [colours]) // eslint-disable-line react-hooks/exhaustive-deps

  const end = () => {
    g.phase = 'over'
    g.guide = null
    const b = Math.max(readBest(), g.score)
    try {
      localStorage.setItem(BEST_KEY, String(b))
    } catch {
      /* not saved */
    }
    setBest(b)
    setPhase('over')
    sound.buzz()
  }

  const fire = () => {
    if (g.phase !== 'play' || g.shot) return
    const flight = fly(g.grid, LAUNCH.x, LAUNCH.y, g.angle)
    const lens: number[] = [0]
    for (let i = 1; i < flight.path.length; i++) lens.push(lens[i - 1] + Math.hypot(flight.path[i].x - flight.path[i - 1].x, flight.path[i].y - flight.path[i - 1].y))
    g.shot = { flight, colour: g.cur, d: 0, len: lens[lens.length - 1], lens }
    g.guide = null
    sound.blip(g.cur)
    sync(true)
  }

  const settle = (s: Shot) => {
    const before = g.grid
    const { grid, popped, dropped } = land(before, s.flight.cell, s.colour)
    g.grid = grid
    addFx([
      ...popped.map((c) => ({ ...centre(c.r, c.c, grid.off), hue: hueOf(s.colour), fall: false })),
      ...dropped.map((c) => ({ ...centre(c.r, c.c, grid.off), hue: hueOf(before.rows[c.r]?.[c.c] ?? s.colour), fall: true })),
    ])
    if (popped.length) {
      g.score += points(popped.length, dropped.length)
      g.misses = 0
      sound.pop()
      setAnnounce(`${popped.length} popped${dropped.length ? `, ${dropped.length} fell` : ''}`)
    } else if (++g.misses >= MISSES_PER_ROW) {
      g.misses = 0
      g.grid = addRow(g.grid, Math.max(1, coloursOn(g.grid).length || 1))
      setAnnounce('The ceiling came down')
    }
    setScore(g.score)
    if (isCleared(g.grid)) {
      g.score += 500
      g.level++
      g.grid = makeGrid(Math.min(4 + g.level, 7), Math.min(colours, 2 + g.level))
      setScore(g.score)
      setAnnounce('All cleared!')
    }
    if (isLost(g.grid)) {
      sync(false)
      return end()
    }
    const on = coloursOn(g.grid)
    g.cur = on.includes(g.next) ? g.next : pick()
    g.next = pick()
    sync(false)
    aim(g.angle)
  }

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
      u = Math.min(w / WIDTH, h / HEIGHT)
      ox = (w - WIDTH * u) / 2
      oy = (h - HEIGHT * u) / 2
      setGeo({ u, ox, oy })
    }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(box)

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // fly along the path (the bubble itself is a real task bubble, moved here)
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
      // the guide and the lose line
      ctx.clearRect(0, 0, w, h)
      const lineY = 1 + (LOSE_ROW + 0.5) * ROW_H
      ctx.strokeStyle = 'rgba(120,100,160,0.2)'
      ctx.setLineDash([u * 0.5, u * 0.5])
      ctx.lineWidth = Math.max(1, u * 0.12)
      ctx.beginPath()
      ctx.moveTo(ox, oy + lineY * u)
      ctx.lineTo(ox + WIDTH * u, oy + lineY * u)
      ctx.stroke()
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
      g.cancel = y > LAUNCH.y - 1.5 && Math.hypot(x - LAUNCH.x, y - LAUNCH.y) < 4
      if (!g.cancel) aim(Math.atan2(LAUNCH.y - y, x - LAUNCH.x))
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
      ro.disconnect()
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

  // a bubble exactly like the task bubbles elsewhere (the same .pad look), `x`/`y` in radii
  const dot = (key: string | number, x: number, y: number, hue: number, extra = '', scale = 1) => {
    const d = geo.u * 2 * 0.96 * scale
    return (
      <div
        key={key}
        aria-hidden
        className={`pad pointer-events-none absolute rounded-full ${extra}`}
        style={{ ...colorVars(hue, 1), left: 0, top: 0, width: d, height: d, transform: `translate(${geo.ox + x * geo.u - d / 2}px, ${geo.oy + y * geo.u - d / 2}px)` }}
      />
    )
  }
  const panel = 'glass pointer-events-auto rounded-2xl !bg-white/95'
  return (
    <div data-ui data-bubble-game role="dialog" aria-label="Bubble shooter" className="absolute inset-0 z-30 flex flex-col bg-white/70 backdrop-blur-md">
      <div className="flex items-center justify-between px-4 pt-3 text-xs text-ink-soft">
        <span className="whitespace-nowrap tabular-nums" role="status">
          score <b className="font-display text-base font-bold text-lilac-600">{score}</b>
          <span className="mx-1.5 text-ink-faint">•</span>best <b className="font-display text-base font-bold text-lilac-600">{Math.max(best, score)}</b>
        </span>
        <button type="button" onClick={onClose} aria-label="Leave the game" className="grid h-8 w-8 place-items-center rounded-full text-ink-faint hover:bg-white/70 hover:text-ink">
          ✕
        </button>
      </div>
      <div ref={wrap} className="relative min-h-0 flex-1">
        <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-none" aria-label="Game board: drag to aim, let go to fire. Arrow keys turn, space fires." />
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {view.grid.rows.flatMap((row, r) => row.map((v, c) => (v === null ? null : dot(`${r}:${c}:${view.grid.off}`, centre(r, c, view.grid.off).x, centre(r, c, view.grid.off).y, hueOf(v)))))}
          {view.fx.map((f) => dot(f.id, f.x, f.y, f.hue, f.fall ? 'bubble-fall' : 'bubble-pop'))}
          {phase === 'play' && !view.flying && dot('cur', LAUNCH.x, LAUNCH.y, hueOf(view.cur))}
          {phase === 'play' && dot('next', LAUNCH.x - 5, LAUNCH.y + 0.6, hueOf(view.next), '', 0.62)}
          <div ref={shotEl} aria-hidden className="pad absolute rounded-full" style={{ ...colorVars(285, 1), left: 0, top: 0, width: geo.u * 2 * 0.96, height: geo.u * 2 * 0.96, opacity: 0 }} />
        </div>
        {phase !== 'play' && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-4">
            <div className={`${panel} flex w-fit max-w-[min(100%,22rem)] flex-col items-center gap-3 px-6 py-4 text-center`}>
              <div className="font-display text-xl leading-tight">{phase === 'over' ? 'Game over!' : 'Bubble shooter'}</div>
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
              ) : (
                <p className="text-xs text-ink-soft">Drag to aim, let go to fire. Match three or more of a colour to pop them. Drag back down onto the launcher to cancel a shot.</p>
              )}
              <button type="button" onClick={start} className="pointer-events-auto whitespace-nowrap rounded-full bg-lilac-500 px-4 py-1.5 text-sm font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600">
                {phase === 'over' ? 'Play again' : 'Play'}
              </button>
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
