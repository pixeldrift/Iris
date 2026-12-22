import { useEffect, useRef, useState } from 'react'
import * as sound from '../audio/engine'
import { HITS, MAX_PULL, MIN_PULL, R0, rubberPull, step, velocityFor, WIDTH, type Ball, type Event, type Shot, type World } from '../core/slingshot'
import { useStore } from '../state/store'
import { colorVars } from '../ui/taskColor'
import { WaterRipples, type WaterHandle } from '../ui/WaterRipples'

const HUES = [285, 40, 175, 340, 215, 100, 10, 250]
/** the launch zone: this tall below the divider, with the bubble at its top so there is room to pull back */
const LINE_FROM_BOTTOM = 310
const GRID = 32
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The progress arc along the bottom of the bubble, as on the Pond's bubbles, filling a point at a time. */
function HitArc({ r, pct }: { r: number; pct: number }) {
  const span = 124
  const sw = Math.max(2.5, r * 0.045) * 1.4
  const R = r - sw / 2 - r * 0.03
  const at = (deg: number) => [r + R * Math.cos((deg * Math.PI) / 180), r + R * Math.sin((deg * Math.PI) / 180)]
  const [lx, ly] = at(90 + span / 2)
  const [rx, ry] = at(90 - span / 2)
  const [px, py] = at(90 + span / 2 - (span * pct) / 100)
  return (
    <svg role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Hits" width={r * 2} height={r * 2} viewBox={`0 0 ${r * 2} ${r * 2}`} className="pointer-events-none absolute left-0 top-0 overflow-visible">
      <path d={`M${lx},${ly} A${R},${R} 0 0 0 ${rx},${ry}`} fill="none" style={{ stroke: 'hsla(var(--h, 285), calc(50% * var(--s, 1)), 62%, 0.22)' }} strokeWidth={sw} strokeLinecap="round" />
      {pct > 0 && <path d={`M${lx},${ly} A${R},${R} 0 0 0 ${px},${py}`} fill="none" style={{ stroke: 'hsl(var(--h, 285), calc(58% * var(--s, 1)), 58%)', transition: 'all 0.3s' }} strokeWidth={sw} strokeLinecap="round" />}
    </svg>
  )
}

/** A bubble with its progress arc. */
function Bubble({ ball, size, r = 0, innerRef, popping = false, delay = 0 }: { ball: Pick<Ball, 'hue' | 'hits'>; size: number; /** radius in the world's units */ r?: number; innerRef?: (el: HTMLDivElement | null) => void; popping?: boolean; delay?: number }) {
  const pct = Math.min(100, (ball.hits / HITS) * 100)
  return (
    <div ref={innerRef} className={`pad absolute grid place-items-center rounded-full ${popping ? 'bubble-pop' : ''}`} style={{ ...colorVars(ball.hue, 1), inset: 0, animationDelay: popping ? `${delay}ms` : undefined }}>
      {size > 30 && <HitArc r={r} pct={pct} />}
    </div>
  )
}

/**
 * Sling Pop (a game in the spatial view): pull a bubble back and let go like a bow. It flies the other way, bounces, comes to rest and swells.
 * Bubbles it hits take a point of five; popping gives the ones nearby a point too. Coming back below the line ends the game.
 */
export function SlingGame({ onClose }: { onClose: () => void }) {
  const best = useStore((s) => s.settings.slingBest)
  const [phase, setPhase] = useState<'idle' | 'play' | 'over'>('idle')
  const [score, setScore] = useState(0)
  const [balls, setBalls] = useState<Ball[]>([])
  const [leaving, setLeaving] = useState<(Ball & { delay: number })[]>([])
  const [next, setNext] = useState({ hue: HUES[0], key: 0 })
  /** the colour the divider glows when a bubble touches it (ending the game) */
  /** how close a returning bubble is to the line, 0 to 1: the line glows more as it nears */
  const [near, setNear] = useState(0)
  const [glow, setGlow] = useState<number | null>(null)
  const [fly, setFly] = useState(HUES[0])
  const [box, setBox] = useState({ w: 0, h: 0 })
  const wrap = useRef<HTMLDivElement>(null)
  const water = useRef<WaterHandle>(null)
  const shotEl = useRef<HTMLDivElement>(null)
  const siteEl = useRef<HTMLDivElement>(null)
  const guide = useRef<SVGLineElement>(null)
  const els = useRef(new Map<number, HTMLElement>())
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms))
  const g = useRef({
    phase: 'idle' as 'idle' | 'play' | 'over',
    world: { h: 1500, line: 1285 } as World,
    balls: [] as Ball[],
    shot: null as Shot | null,
    ready: false,
    score: 0,
    serial: 1,
    hue: HUES[0],
    pull: null as { id: number; dx: number; dy: number; len: number; ticks: number } | null,
  }).current

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const size = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    size()
    const ro = new ResizeObserver(size)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  // the world is 1000 wide and as tall as the space is, drawn to fit
  const s = box.w ? box.w / WIDTH : 1
  const H = box.w ? box.h / s : 1500
  // the divider sits on the nearest horizontal line of the grid behind
  const line = box.w ? Math.round((H - LINE_FROM_BOTTOM) * s / GRID) * GRID / s : H - LINE_FROM_BOTTOM
  g.world = { h: H, line }
  const anchor = { x: WIDTH / 2, y: line + R0 + 22 }

  const sync = () => setBalls(g.balls.map((b) => ({ ...b })))
  const ripple = (x: number, y: number, r: number, strength: number) => {
    if (calm()) return
    water.current?.ripple(x * s, y * s, { hw: r * s, hh: r * s, strength })
  }
  const jiggle = (id: number, amp = 1.12) => {
    if (calm()) return
    els.current.get(id)?.animate([{ scale: 1 }, { scale: amp, offset: 0.3 }, { scale: 0.96, offset: 0.65 }, { scale: 1 }], { duration: 420, easing: 'ease-out' })
  }
  const deal = () => {
    g.hue = HUES[Math.floor(Math.random() * HUES.length)]
    g.ready = true
    setNext((n) => ({ hue: g.hue, key: n.key + 1 }))
  }
  const add = (n: number) => {
    g.score += n
    setScore(g.score)
  }

  const start = () => {
    timers.current.forEach(clearTimeout)
    g.balls = []
    g.shot = null
    g.score = 0
    setGlow(null)
    setNear(0)
    g.phase = 'play'
    setScore(0)
    setLeaving([])
    sync()
    setPhase('play')
    deal()
  }

  const end = (frozen?: Shot | null) => {
    g.phase = 'over'
    g.ready = false
    g.shot = null
    if (shotEl.current) shotEl.current.style.display = 'none'
    sound.buzz()
    // (the bubble that touched the line stops where it is, and pops with the rest)
    const all = [...g.balls, ...(frozen ? [{ id: -1, x: frozen.x, y: frozen.y, r: frozen.r, hue: frozen.hue, hits: 0 }] : [])].map((b, i) => ({ ...b, delay: 380 + i * 35 }))
    // everything gives a quick jiggle, then pops (no points)
    g.balls.forEach((b) => jiggle(b.id, 1.2))
    setNear(0)
    later(() => {
      g.balls = []
      sync()
      setLeaving(all)
      all.slice(0, 8).forEach((b, i) => later(() => sound.pop(), b.delay - 380 + i * 60))
    }, 380)
    useStore.getState().setSlingBest(g.score)
    later(() => setPhase('over'), 380 + all.length * 35 + 700)
  }

  const handle = (events: Event[]) => {
    let changed = false
    for (const e of events) {
      if (e.type === 'wall') {
        const sh = g.shot
        sound.clack()
        if (sh) ripple(sh.x, sh.y, sh.r * 0.8, 0.12)
      } else if (e.type === 'hit') {
        add(1)
        changed = true
        jiggle(e.id)
        const b = g.balls.find((x) => x.id === e.id)
        if (!e.full) sound.clack()
        if (b) ripple(b.x, b.y, b.r, 0.3)
      } else if (e.type === 'point') {
        changed = true
        jiggle(e.id, 1.07)
      } else if (e.type === 'pop') {
        add(5)
        changed = true
        sound.pop()
      } else if (e.type === 'settled') {
        const ball = { ...e.ball, id: g.serial++ }
        g.balls.push(ball)
        g.shot = null
        if (shotEl.current) shotEl.current.style.display = 'none'
        sound.stick()
        ripple(ball.x, ball.y, ball.r * 1.2, 0.55)
        changed = true
        deal()
      } else if (e.type === 'fizzle') {
        g.shot = null
        if (shotEl.current) shotEl.current.style.display = 'none'
        deal()
      } else if (e.type === 'lost') {
        setGlow(g.shot?.hue ?? g.hue)
        changed = true
        end(g.shot)
      }
    }
    if (changed) sync()
  }

  // the physics loop, while a bubble is in flight
  const nearRef = useRef(0)
  const [glowHue, setGlowHue] = useState(285)
  const raf = useRef(0)
  const loop = useRef<(t: number) => void>(() => {})
  const lastT = useRef(0)
  loop.current = (t) => {
    const sh = g.shot
    if (!sh || g.phase !== 'play') return
    const dt = Math.min(1 / 30, Math.max(0.001, (t - lastT.current) / 1000))
    lastT.current = t
    // balls that pop are taken out of the simulation at once, and drawn popping
    const before = new Set(g.balls.map((b) => b.id))
    const popped = new Map(g.balls.map((b) => [b.id, { ...b }]))
    const res = step(g.world, g.balls, sh, dt)
    const gone = [...before].filter((id) => !g.balls.some((b) => b.id === id))
    if (gone.length) {
      const depth = new Map<number, number>()
      for (const e of res.events) if (e.type === 'pop') depth.set(e.id, e.depth)
      const out = gone.map((id) => ({ ...popped.get(id)!, delay: (depth.get(id) ?? 0) * 110 }))
      setLeaving((l) => [...l, ...out])
      out.forEach((b) => {
        ripple(b.x, b.y, b.r * 1.6, 0.6)
        later(() => setLeaving((l) => l.filter((x) => x.id !== b.id)), 900)
      })
    }
    handle(res.events)
    if (g.shot && g.phase === 'play') {
      const d = g.world.line - (sh.y + sh.r)
      const close = sh.crossed && sh.vy > 0 && sh.growTo === null && d < 300 ? 1 - Math.max(0, d) / 300 : 0
      if (Math.abs(close - nearRef.current) > 0.02) ((nearRef.current = close), setNear(close))
      if (close) setGlowHue(sh.hue)
    } else if (nearRef.current) ((nearRef.current = 0), setNear(0))
    const el = shotEl.current
    if (el && g.shot) {
      el.style.display = 'block'
      el.style.width = el.style.height = `${sh.r * 2}px`
      el.style.transform = `translate(${sh.x - sh.r}px, ${sh.y - sh.r}px)`
    }
    if (g.shot && g.phase === 'play') raf.current = requestAnimationFrame(loop.current)
  }

  const world = (e: React.PointerEvent): { x: number; y: number } => {
    const r = wrap.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s }
  }
  const showPull = (dx: number, dy: number, len: number) => {
    const el = siteEl.current
    if (el) el.style.transform = `translate(${dx}px, ${dy}px)`
    const ln = guide.current
    if (ln) {
      const v = len ? (len / MAX_PULL) * 420 : 0
      const ux = len ? -dx / len : 0
      const uy = len ? -dy / len : 0
      // (from the middle of the pulled-back bubble, so there is no gap)
      ln.setAttribute('x1', String(anchor.x + dx))
      ln.setAttribute('y1', String(anchor.y + dy))
      ln.setAttribute('x2', String(anchor.x + dx + ux * v))
      ln.setAttribute('y2', String(anchor.y + dy + uy * v))
      ln.style.opacity = len > MIN_PULL ? '1' : '0'
    }
  }
  /** let go without enough pull: the bubble snaps back past its place and settles, like a spring */
  const springBack = (dx = 0, dy = 0) => {
    showPull(0, 0, 0)
    const el = siteEl.current
    if (el && !calm()) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: `${-dx * 0.3}px ${-dy * 0.3}px`, offset: 0.5 }, { translate: `${dx * 0.1}px ${dy * 0.1}px`, offset: 0.75 }, { translate: '0 0' }], { duration: 420, easing: 'ease-out' })
  }

  const down = (e: React.PointerEvent) => {
    if (g.phase !== 'play' || !g.ready || g.shot || (e.pointerType === 'mouse' && e.button !== 0)) return
    const p = world(e)
    if (p.y < g.world.line - 20) return
    wrap.current!.setPointerCapture(e.pointerId)
    g.pull = { id: e.pointerId, dx: 0, dy: 0, len: 0, ticks: 0 }
    ;(g.pull as unknown as { from: { x: number; y: number } }).from = p
  }
  const move = (e: React.PointerEvent) => {
    const pl = g.pull as (typeof g.pull & { from: { x: number; y: number } }) | null
    if (!pl || pl.id !== e.pointerId) return
    const p = world(e)
    const c = rubberPull(p.x - pl.from.x, p.y - pl.from.y)
    // the slider sound as the pull grows (a tick every so often)
    const ticks = Math.floor(c.len / 22)
    if (ticks !== pl.ticks) sound.sliderTick()
    Object.assign(pl, { dx: c.dx, dy: c.dy, len: c.len, ticks })
    showPull(c.dx, c.dy, c.len)
  }
  const up = (e: React.PointerEvent) => {
    const pl = g.pull
    if (!pl || pl.id !== e.pointerId) return
    g.pull = null
    if (pl.len < MIN_PULL) return springBack(pl.dx, pl.dy)
    const v = velocityFor(pl.dx, pl.dy, g.world.h)
    // (it leaves from where it was pulled back to, and is snapped back toward the bow)
    const sx = Math.max(R0, Math.min(WIDTH - R0, anchor.x + pl.dx))
    g.shot = { x: sx, y: anchor.y + pl.dy, r: R0, vx: v.vx, vy: v.vy, hue: g.hue, crossed: false, growTo: null, growFrom: 0, growT: 0 }
    g.ready = false
    setFly(g.hue)
    setNext((n) => ({ ...n, key: -1 }))
    showPull(0, 0, 0)
    sound.blip(Math.max(0, HUES.indexOf(g.hue)))
    const el = shotEl.current
    if (el) {
      el.style.display = 'block'
      el.style.background = ''
      el.dataset.hue = String(g.hue)
    }
    lastT.current = performance.now()
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(loop.current)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const shotHue = fly
  return (
    <div data-sling-game role="dialog" aria-label="Sling Pop" className="absolute inset-0 z-30 sling-in">
      {/* everything else is covered; only the grid (the same one) shows */}
      <div className="space-grid pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute left-0 right-0 top-0 z-10 flex items-start justify-between px-4 pt-3 text-xs text-ink-soft">
        <span className="whitespace-nowrap tabular-nums">
          score <b className="font-display text-3xl font-bold leading-none text-lilac-600">{score}</b>
          <span className="ml-3 text-[0.65rem] text-ink-faint">
            best <b className="font-display text-sm font-bold text-lilac-500">{Math.max(best, score)}</b>
          </span>
        </span>
        <button type="button" onClick={onClose} aria-label="Leave the game" className="pointer-events-auto grid h-9 w-9 place-items-center rounded-full bg-white/80 text-ink-faint shadow-md hover:text-ink">
          ✕
        </button>
      </div>
      <div ref={wrap} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="absolute inset-0 touch-none select-none">
        <WaterRipples ref={water} className="pointer-events-none absolute inset-0" />
        {box.w > 0 && (
          <div className="absolute left-0 top-0 origin-top-left" style={{ width: WIDTH, height: H, transform: `scale(${s})` }}>
            {/* the divider: light and a little soft, as in Bubble Shoot */}
            {/* the warning glow is a soft gradient whose opacity changes (no blur or shadow to redraw, which flickered) */}
            <div
              className="pointer-events-none absolute left-0 right-0"
              style={{ top: g.world.line - 130, height: 170, opacity: glow !== null ? 1 : near, transition: 'opacity 0.12s linear', background: `linear-gradient(to bottom, transparent 0%, hsl(${glow ?? glowHue} 90% 64% / 0.5) 76%, transparent 100%)` }}
            />
            <div
              className="pointer-events-none absolute left-0 right-0"
              style={glow === null ? { top: g.world.line - 1, height: 2, background: 'rgb(var(--lr-400) / 0.5)' } : { top: g.world.line - 2, height: 5, background: `hsl(${glow} 85% 62%)` }}
            />
            <svg className="pointer-events-none absolute inset-0" width={WIDTH} height={H} aria-hidden>
              <line ref={guide} stroke="rgb(var(--lr-400))" strokeWidth={5} strokeLinecap="round" strokeDasharray="2 16" style={{ opacity: 0, transition: 'opacity 0.15s' }} />
            </svg>
            {balls.map((b) => (
              <div key={b.id} className="absolute" style={{ left: b.x - b.r, top: b.y - b.r, width: b.r * 2, height: b.r * 2, }}>
                <Bubble ball={b} size={b.r * 2 * s} r={b.r} innerRef={(el) => (el ? els.current.set(b.id, el) : els.current.delete(b.id))} />
              </div>
            ))}
            {leaving.map((b) => (
              <div key={`x${b.id}`} className="pointer-events-none absolute" style={{ left: b.x - b.r, top: b.y - b.r, width: b.r * 2, height: b.r * 2 }}>
                <Bubble ball={b} size={b.r * 2 * s} r={b.r} popping delay={b.delay} />
              </div>
            ))}
            {/* the bubble in flight */}
            <div ref={shotEl} className="pointer-events-none absolute left-0 top-0" style={{ display: 'none' }}>
              <Bubble ball={{ hue: shotHue, hits: 0 }} size={0} />
            </div>
            {/* the one waiting to be pulled back */}
            {phase === 'play' && next.key >= 0 && (
              <div className="absolute" style={{ left: anchor.x - R0, top: anchor.y - R0, width: R0 * 2, height: R0 * 2 }}>
                <div ref={siteEl} key={next.key} className="absolute inset-0 bubble-in">
                  <Bubble ball={{ hue: next.hue, hits: 0 }} size={0} />
                </div>
              </div>
            )}
            {phase === 'play' && <p className="pointer-events-none absolute inset-x-0 text-center text-[0.8rem] text-ink-faint" style={{ top: H - 36, transform: 'scale(1.6)' }}>Pull back and let go</p>}
          </div>
        )}
        {(phase === 'idle' || phase === 'over') && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center px-4">
            <div className="glass pointer-events-auto flex w-fit max-w-[min(100%,24rem)] flex-col items-center gap-3 rounded-2xl !bg-white/95 px-6 py-4 text-center">
              <div className="font-display text-xl leading-tight">{phase === 'over' ? 'Game over!' : 'Sling Pop'}</div>
              {phase === 'over' ? (
                <div className="flex items-start justify-center gap-7">
                  {(
                    [
                      ['score', score],
                      ['best', Math.max(best, score)],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <div className="font-display text-4xl leading-none text-lilac-600 tabular-nums">{v}</div>
                      <div className="mt-1 text-xs text-ink-soft">{k}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-ink-soft">Pull a bubble back at the bottom and let go: it flies the other way, bounces, and swells where it stops. Each hit fills a bubble’s bar, and a full one pops and nudges its neighbours. If a bubble bounces back below the line, it’s over.</p>
              )}
              <button type="button" onClick={start} className="whitespace-nowrap rounded-full bg-lilac-500 px-4 py-1.5 text-sm font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600">
                {phase === 'over' ? 'Play again' : 'Play'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
