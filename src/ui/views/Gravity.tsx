import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { satOf } from '../../core/color'
import { stepSim, WATER_FEEL, type SimNode } from '../../core/flock'
import { bandAt, diameterOf, DIAMETER, fitZoom, LAYERS, layerOf, MAX_ZOOM, MIN_ZOOM, nearestSize, packHomes, planBands, SIZE_ORDER, stepSize, type Band, type Layer } from '../../core/gravity'
import { groupLook } from '../../core/looks'
import { isDoneNow } from '../../core/recurrence'
import { sizeInfo } from '../../core/size'
import { effectiveUrgency, weightOf } from '../../core/tasks'
import type { Task, TaskSize } from '../../core/types'
import { useStore } from '../../state/store'
import { openCompose } from '../NewTask'
import { BubbleChrome } from '../BubbleChrome'
import { targetAt, useDnd } from '../dnd'
import { HOLD_MS, HOLD_SLOP } from '../holdRule'
import { colorVars, useExtraHues } from '../taskColor'
import { TitleFit } from '../TitleFit'
import { useLeaveClass, useVisibleTasks } from '../useVisible'
import { ZoomControl } from '../ZoomControl'
import { IconGame } from '../icons'
import { Tip } from '../Tip'
import { BubbleShooter } from '../gravity/BubbleShooter'
import { paletteOf } from '../../core/popgame'

/**
 * Gravity: the tasks floating in layers by how big they are, like fluids of different density that do not mix. Big is at the top and quick at the
 * bottom; what is not sized yet waits in the fog above. Drag a bubble sideways to make it bigger or smaller (it eases to the nearest of the four sizes
 * and floats to its layer), or hold it and move it into another layer. Tap one to open it.
 */

/** Each layer's colour: heavier is deeper. The fog is gray. */
const TINT: Record<Layer, string> = {
  fog: 'hsl(262 10% 86% / 0.5)',
  big: 'hsl(268 55% 86% / 0.42)',
  medium: 'hsl(238 60% 89% / 0.42)',
  small: 'hsl(200 62% 90% / 0.42)',
  quick: 'hsl(165 55% 90% / 0.42)',
}
const NAME: Record<Layer, { name: string; hint: string }> = {
  fog: { name: 'Not sized yet', hint: 'drag sideways to size it' },
  big: { name: 'Big', hint: sizeInfo('big').hint },
  medium: { name: 'Medium', hint: sizeInfo('medium').hint },
  small: { name: 'Small', hint: sizeInfo('small').hint },
  quick: { name: 'Quick', hint: sizeInfo('quick').hint },
}

interface Api {
  tank: React.RefObject<HTMLDivElement | null>
  scroller: React.RefObject<HTMLDivElement | null>
  register: (id: string, el: HTMLElement | null) => void
  radius: (id: string) => number
  grab: (id: string) => void
  scaling: (id: string, d: number) => void
  scaleEnd: (id: string, d: number) => void
  carry: (id: string, cx: number, cy: number) => void
  carryEnd: (id: string, cx: number, cy: number, target: string | null) => void
  scaleBegin: (id: string) => void
}

const Bub = memo(function Bub({ task, r, hue, start, api }: { task: Task; r: number; hue: number; start: { x: number; y: number }; api: Api }) {
  const select = useStore((s) => s.select)
  const update = useStore((s) => s.updateTask)
  const leave = useLeaveClass(task)
  const el = useRef<HTMLDivElement>(null)
  const first = useRef(start).current
  useEffect(() => {
    api.register(task.id, el.current)
    return () => api.register(task.id, null)
  }, [api, task.id])

  // One finger, three meanings. Sideways at once: scale it. Held still for a moment: pick it up and move it (anywhere, even onto a group in the sidebar).
  // Up or down before it was held: that is scrolling, and it is left alone. (With a mouse there is no waiting: the first direction decides.)
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const touch = e.pointerType === 'touch'
    const sx = e.clientX
    const sy = e.clientY
    const t0 = Date.now()
    const d0 = api.radius(task.id) * 2
    let mode: 'wait' | 'scale' | 'move' = 'wait'
    let armed = !touch
    let d = d0
    const timer = touch
      ? window.setTimeout(() => {
          armed = true
          navigator.vibrate?.(8)
        }, HOLD_MS)
      : 0
    const block = (ev: TouchEvent) => mode !== 'wait' && ev.cancelable && ev.preventDefault()
    const stop = () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('touchmove', block)
      document.body.classList.remove('dragging')
    }
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx
      const dy = ev.clientY - sy
      if (mode === 'wait') {
        const dist = Math.hypot(dx, dy)
        if (touch && !armed) {
          if (dist <= HOLD_SLOP) return
          if (Math.abs(dx) > Math.abs(dy) * 1.2) mode = 'scale'
          else return stop() // (a scroll)
        } else {
          if (dist < 5) return
          mode = !touch && Math.abs(dx) > Math.abs(dy) * 1.2 ? 'scale' : 'move'
        }
        window.clearTimeout(timer)
        document.body.classList.add('dragging')
        if (mode === 'scale') api.scaleBegin(task.id)
        else api.grab(task.id)
      }
      if (mode === 'scale') {
        d = Math.min(DIAMETER.big * MAX_ZOOM, Math.max(DIAMETER.quick * MIN_ZOOM * 0.8, d0 * Math.exp(dx * 0.006)))
        api.scaling(task.id, d)
      } else {
        const over = targetAt(ev.clientX, ev.clientY)
        const rect = api.scroller.current?.getBoundingClientRect()
        const outside = !rect || ev.clientX < rect.left || ev.clientX > rect.right || ev.clientY < rect.top || ev.clientY > rect.bottom
        useDnd.setState({ drag: { payload: { type: 'task', id: task.id }, label: task.title, ghost: outside || useStore.getState().sidebarOpen, x: ev.clientX, y: ev.clientY }, over })
        const t = api.tank.current?.getBoundingClientRect()
        if (t) api.carry(task.id, ev.clientX - t.left, ev.clientY - t.top)
        // near the top or bottom edge: the tank scrolls under the finger
        const sc = api.scroller.current
        if (sc && rect) {
          if (ev.clientY < rect.top + 40) sc.scrollTop -= 12
          else if (ev.clientY > rect.bottom - 40) sc.scrollTop += 12
        }
      }
    }
    const up = (ev: PointerEvent) => {
      stop()
      if (mode === 'scale') api.scaleEnd(task.id, d)
      else if (mode === 'move') {
        const target = targetAt(ev.clientX, ev.clientY)
        const t = api.tank.current?.getBoundingClientRect()
        // the browser still sends a click after a drag: swallow it
        window.addEventListener('click', (c) => c.stopPropagation(), { capture: true, once: true })
        window.setTimeout(() => undefined, 0)
        api.carryEnd(task.id, t ? ev.clientX - t.left : 0, t ? ev.clientY - t.top : 0, target)
        useDnd.setState({ drag: null, over: null })
      } else if (Date.now() - t0 < 600 && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) select(task.id)
    }
    const cancel = () => {
      stop()
      if (mode === 'scale') api.scaleEnd(task.id, d0)
      else if (mode === 'move') {
        api.carryEnd(task.id, 0, 0, null)
        useDnd.setState({ drag: null, over: null })
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('touchmove', block, { passive: false })
  }

  const done = isDoneNow(task)
  const extras = useExtraHues(task)
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') select(task.id)
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      update(task.id, { size: stepSize(task.size, e.key === 'ArrowRight' ? 1 : -1) })
    }
  }
  return (
    <div ref={el} data-node data-task-id={task.id} className="absolute left-0 top-0 z-10 will-change-transform" style={{ width: r * 2, height: r * 2, transform: `translate(${first.x - r}px, ${first.y - r}px)`, ['--r' as string]: r }}>
      <div className={`bloom-in h-full w-full ${leave}`}>
        <div
          role="button"
          tabIndex={0}
          aria-label={`${task.title || 'Untitled'}, ${task.size ? sizeInfo(task.size).label : 'not sized yet'}. Left and right arrows change the size.`}
          onPointerDown={down}
          onKeyDown={key}
          className={`pad gravity-pad ${task.image ? `pad-photo ${task.imageTint === false ? 'untinted' : ''}` : ''} relative grid h-full w-full cursor-grab touch-pan-y select-none place-items-center rounded-full text-center outline-none transition-[opacity,transform] hover:scale-105 focus-visible:ring-2 focus-visible:ring-lilac-500 ${done ? 'opacity-50' : ''} ${!task.size ? 'opacity-80 saturate-[0.55]' : ''}`}
          style={{ '--h': Math.max(0, hue), '--s': satOf(hue), '--u': effectiveUrgency(task), ...colorVars(null, effectiveUrgency(task), extras), ...(task.image ? { '--photo': `url("${task.image}")` } : {}), padding: r >= 26 ? 'calc(var(--r) * 0.34 * 1px) calc(var(--r) * 0.14 * 1px) calc(var(--r) * 0.46 * 1px)' : 'calc(var(--r) * 0.14 * 1px)' } as React.CSSProperties}
          title={task.title}
        >
          {!!task.title && <TitleFit text={task.title} font="calc(var(--r) * 0.26 * 1px)" lineHeight={1.1} />}
          <BubbleChrome task={task} r={r} minExtras={36} floor={58} />
        </div>
      </div>
    </div>
  )
})

export function Gravity() {
  const scroller = useRef<HTMLDivElement>(null)
  const tank = useRef<HTMLDivElement>(null)
  const visible = useVisibleTasks()
  const folders = useStore((s) => s.folders)
  const scope = useStore((s) => s.scope)
  const update = useStore((s) => s.updateTask)
  const dropTask = useStore((s) => s.dropTask)

  const [dims, setDims] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const ro = new ResizeObserver(() => setDims({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setDims({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])
  const [zoom, setZoom] = useState(1)

  // which tasks are in which layer (the most important first, so the pile has the same order every time)
  const byLayer = useMemo(() => {
    const m = new Map<Layer, Task[]>()
    for (const t of [...visible].sort((a, b) => weightOf(b) - weightOf(a) || a.createdAt - b.createdAt || a.id.localeCompare(b.id))) {
      const l = layerOf(t.size)
      m.set(l, [...(m.get(l) ?? []), t])
    }
    return m
  }, [visible])
  const counts = useMemo(() => Object.fromEntries([...byLayer].map(([l, ts]) => [l, ts.length])) as Partial<Record<Layer, number>>, [byLayer])
  const plan = useMemo(() => planBands(counts, dims.w, dims.h, zoom), [counts, dims, zoom])
  const planRef = useRef(plan)
  planRef.current = plan
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom

  const hueOf = useCallback((t: Task) => groupLook(t, folders, scope).main?.hue ?? 285, [folders, scope])

  // ---- the little physics: each bubble is drawn where it settles near its resting place in its layer
  const nodes = useRef(new Map<string, SimNode>())
  const els = useRef(new Map<string, HTMLElement>())
  const homes = useRef(new Map<string, { x: number; y: number }>())
  const raf = useRef(0)
  const running = useRef(false)
  const grabbed = useRef(0)
  const paint = useCallback(() => {
    for (const n of nodes.current.values()) {
      const e = els.current.get(n.id)
      if (e) e.style.transform = `translate(${n.x - n.r}px, ${n.y - n.r}px)`
    }
  }, [])
  const wake = useCallback(() => {
    if (running.current) return
    running.current = true
    const tick = () => {
      const list = [...nodes.current.values()]
      const { energy } = stepSim(list, { home: 0.02, magnet: 0, damping: WATER_FEEL.damping, push: WATER_FEEL.push }, () => false)
      const w = dimsRef.current.w
      const h = planRef.current.height
      for (const n of list) {
        n.x = Math.min(w - n.r, Math.max(n.r, n.x))
        n.y = Math.min(h - n.r, Math.max(n.r, n.y))
      }
      paint()
      if (list.length && (energy > 0.02 || grabbed.current > 0)) raf.current = requestAnimationFrame(tick)
      else running.current = false
    }
    raf.current = requestAnimationFrame(tick)
  }, [paint])
  const dimsRef = useRef(dims)
  dimsRef.current = dims
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const [starts] = useState(() => new Map<string, { x: number; y: number }>())
  useEffect(() => {
    if (!dims.w) return
    const ids = new Set(visible.map((t) => t.id))
    for (const id of [...nodes.current.keys()]) if (!ids.has(id)) nodes.current.delete(id)
    for (const band of plan.bands) {
      const list = byLayer.get(band.layer) ?? []
      const d = diameterOf(band.layer, zoom)
      const spots = packHomes(list.length, band, dims.w, d)
      list.forEach((t, i) => {
        const h = spots[i]
        homes.current.set(t.id, h)
        const n = nodes.current.get(t.id)
        if (n) {
          if (!n.heavy) {
            n.hx = h.x
            n.hy = h.y
          }
          n.r = d / 2
        } else {
          // a new bubble starts at its place
          nodes.current.set(t.id, { id: t.id, x: h.x, y: h.y, vx: 0, vy: 0, hx: h.x, hy: h.y, r: d / 2, pinned: false })
          starts.set(t.id, h)
        }
      })
    }
    for (const n of nodes.current.values()) {
      const e = els.current.get(n.id)
      if (e) {
        e.style.width = `${n.r * 2}px`
        e.style.height = `${n.r * 2}px`
        e.style.setProperty('--r', String(n.r))
      }
    }
    paint()
    wake()
  }, [visible, byLayer, plan, dims.w, zoom, paint, wake, starts])

  // ---- gestures (see Bub): live scaling with rings at the four sizes, carrying into a layer
  const [scaling, setScaling] = useState<{ id: string; x: number; y: number; d: number; near: TaskSize; from: Layer } | null>(null)
  const [hot, setHot] = useState<Layer | null>(null)
  const settle = (id: string) => {
    const pad = els.current.get(id)?.querySelector<HTMLElement>('.gravity-pad')
    if (!pad) return
    pad.classList.remove('gravity-settle')
    void pad.offsetWidth
    pad.classList.add('gravity-settle')
  }
  const resize = (n: SimNode, d: number) => {
    n.r = d / 2
    const e = els.current.get(n.id)
    if (e) {
      e.style.width = `${d}px`
      e.style.height = `${d}px`
      e.style.setProperty('--r', String(n.r))
    }
  }
  const api: Api = useMemo(
    () => ({
      tank,
      scroller,
      register: (id, el) => {
        if (el) els.current.set(id, el)
        else els.current.delete(id)
      },
      radius: (id) => nodes.current.get(id)?.r ?? 30,
      scaleBegin: (id) => {
        const n = nodes.current.get(id)
        if (!n) return
        n.heavy = true
        grabbed.current += 1
        const from = layerOf(useStore.getState().tasks.find((x) => x.id === id)?.size)
        setScaling({ id, x: n.x, y: n.y, d: n.r * 2, near: nearestSize(n.r * 2, zoomRef.current), from })
        wake()
      },
      scaling: (id, d) => {
        const n = nodes.current.get(id)
        if (!n) return
        resize(n, d)
        const near = nearestSize(d, zoomRef.current)
        setScaling((s) => {
          if (s && s.id === id && s.near !== near) navigator.vibrate?.(6) // a tick as it passes from one size to the next
          return s && s.id === id ? { ...s, near, x: n.x, y: n.y, d } : s
        })
        wake()
      },
      scaleEnd: (id, d) => {
        const n = nodes.current.get(id)
        const size = nearestSize(d, zoomRef.current)
        setScaling(null)
        grabbed.current = Math.max(0, grabbed.current - 1)
        if (n) {
          n.heavy = false
          resize(n, diameterOf(size, zoomRef.current)) // (it pops to the detent, and its neighbours are nudged out of the way)
          n.vx += 0
        }
        settle(id)
        const t = useStore.getState().tasks.find((x) => x.id === id)
        if (t && t.size !== size) update(id, { size })
        else if (n) {
          const h = homes.current.get(id)
          if (h) ((n.hx = h.x), (n.hy = h.y))
        }
        wake()
      },
      grab: (id) => {
        const n = nodes.current.get(id)
        if (!n) return
        n.heavy = true
        n.homeK = 0.2
        n.hx = n.x
        n.hy = n.y
        grabbed.current += 1
        wake()
      },
      carry: (id, cx, cy) => {
        const n = nodes.current.get(id)
        if (!n) return
        const h = planRef.current.height
        n.hx = Math.min(dimsRef.current.w - n.r, Math.max(n.r, cx))
        n.hy = Math.min(h - n.r, Math.max(n.r, cy))
        const band = bandAt(planRef.current.bands, cy).layer
        setHot((cur) => (cur === band ? cur : band))
        wake()
      },
      carryEnd: (id, cx, cy, target) => {
        const n = nodes.current.get(id)
        grabbed.current = Math.max(0, grabbed.current - 1)
        setHot(null)
        if (n) {
          n.heavy = false
          n.homeK = undefined
        }
        const t = useStore.getState().tasks.find((x) => x.id === id)
        if (target) {
          dropTask(id, target) // (onto a group, a person or a day in the sidebar)
        } else if (t && (cx || cy)) {
          const layer = bandAt(planRef.current.bands, cy).layer
          const size = layer === 'fog' ? null : layer
          if ((t.size ?? null) !== size) {
            update(id, { size })
            settle(id)
          }
        }
        const h = homes.current.get(id)
        if (n && h) ((n.hx = h.x), (n.hy = h.y))
        wake()
      },
    }),
    [wake, update, dropTask],
  )

  const background = useMemo(() => {
    if (!plan.bands.length) return undefined
    // each layer is a solid colour; the blend happens only in a short strip across the boundary
    const BLEND = 28
    const stops: string[] = []
    plan.bands.forEach((b, i) => {
      const c = TINT[b.layer]
      const top = i === 0 ? 0 : b.top + BLEND / 2
      const bottom = i === plan.bands.length - 1 ? plan.height : b.top + b.height - BLEND / 2
      stops.push(`${c} ${Math.round(top)}px`, `${c} ${Math.round(Math.max(top, bottom))}px`)
    })
    return `linear-gradient(to bottom, ${stops.join(', ')})`
  }, [plan])

  // the game's colours: the commonest groups among the bubbles, topped up so there are always at least four
  const [playing, setPlaying] = useState(false)
  const gamePalette = useMemo(() => {
    const out = paletteOf(visible.map(hueOf))
    for (const h of [285, 200, 150, 40, 340, 10]) if (out.length < 4 && !out.includes(h)) out.push(h)
    return out
  }, [visible, hueOf])

  const fit = () => {
    setZoom(fitZoom(counts, dims.w, dims.h))
    scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const zoomBy = (f: number) => setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z * f)))
  const bandOf = (id: string): Band | undefined => plan.bands.find((b) => b.layer === layerOf(visible.find((t) => t.id === id)?.size))

  return (
    <div className="relative flex h-full flex-col">
      <div className="glass relative min-h-0 w-full flex-1 overflow-hidden rounded-[2rem]" style={{ padding: 0 }}>
        <div ref={scroller} className="scroll-soft h-full overflow-y-auto overflow-x-hidden overscroll-x-none touch-pan-y">
          <div
            ref={tank}
            className="relative"
            onClick={(e) => {
              // a tap on empty tank adds a thing (in the current group or filter), already sized for the layer it was tapped in
              if ((e.target as HTMLElement).closest('[data-node]')) return
              const rect = e.currentTarget.getBoundingClientRect()
              const layer = bandAt(planRef.current.bands, e.clientY - rect.top).layer
              openCompose(null, null, (id) => layer !== 'fog' && update(id, { size: layer }))
            }}
            style={{ height: Math.max(plan.height, dims.h), background }}>
            {plan.bands.map((b) => (
              <div key={b.layer} data-layer={b.layer} className={`pointer-events-none absolute inset-x-0 transition-colors duration-200 ${hot === b.layer ? 'bg-white/35' : ''}`} style={{ top: b.top, height: b.height }}>
                <div className="absolute left-3 top-1.5 flex items-baseline gap-2">
                  <span className="font-display text-base italic leading-none text-ink/70">{NAME[b.layer].name}</span>
                  <span className="text-[0.65rem] text-ink-faint">{NAME[b.layer].hint}</span>
                </div>
              </div>
            ))}
            {visible.length === 0 && (() => {
              // in the middle of the Medium layer
              const m = plan.bands.find((b) => b.layer === 'medium')
              return <p className="absolute inset-x-0 -translate-y-1/2 text-center font-display text-lg italic text-ink-faint" style={{ top: m ? m.top + m.height / 2 : '33%' }}>Nothing here to size yet.</p>
            })()}
            {scaling &&
              SIZE_ORDER.map((s) => {
                const d = diameterOf(s, zoom)
                return (
                  <div
                    key={s}
                    aria-hidden
                    className={`pointer-events-none absolute z-[5] rounded-full border-2 border-dashed transition-colors ${scaling.near === s ? 'border-lilac-500 bg-lilac-300/20' : 'border-lilac-400/40'}`}
                    style={{ left: scaling.x - d / 2, top: scaling.y - d / 2, width: d, height: d }}
                  />
                )
              })}
            {scaling && (() => {
              // what letting go now would make it, over the bubble: the size's name, and a small arrow when that moves it to another layer
              const to = layerOf(scaling.near)
              const dir = LAYERS.indexOf(to) === LAYERS.indexOf(scaling.from) ? 0 : LAYERS.indexOf(to) < LAYERS.indexOf(scaling.from) ? 1 : -1
              const up = dir > 0
              return (
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute z-[6] flex -translate-x-1/2 items-center gap-1 rounded-full bg-white/85 px-2.5 py-0.5 text-xs font-medium text-lilac-700 shadow-sm backdrop-blur-sm"
                  style={{ left: Math.min(dims.w - 40, Math.max(40, scaling.x)), top: Math.max(4, scaling.y - scaling.d / 2 - 26) }}
                >
                  {NAME[to].name}
                  {dir !== 0 && (
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-label={up ? 'moves up' : 'moves down'}>
                      <path d={up ? 'M5 8.5V1.8M2 4.6 5 1.6l3 3' : 'M5 1.5v6.7M2 5.4 5 8.4l3-3'} />
                    </svg>
                  )}
                </div>
              )
            })()}
            {dims.w > 0 &&
              visible.map((t) => {
                const b = bandOf(t.id)
                const start = starts.get(t.id) ?? { x: dims.w / 2, y: b ? b.top + b.height / 2 : 0 }
                return <Bub key={t.id} task={t} r={diameterOf(layerOf(t.size), zoom) / 2} hue={hueOf(t)} start={start} api={api} />
              })}
          </div>
        </div>
        {/* top right, where the Pond keeps its pop button: the bubble game */}
        <div data-ui className="absolute right-3 top-3 z-10">
          <Tip label="Bubble Shoot">
            <button onClick={() => setPlaying(true)} aria-label="Bubble Shoot" className="glass-soft grid h-9 w-9 place-items-center rounded-full text-ink-soft transition hover:bg-white/80">
              <IconGame size={19} />
            </button>
          </Tip>
        </div>
        {playing && <BubbleShooter palette={gamePalette} onClose={() => setPlaying(false)} />}
        <div data-ui className="absolute bottom-3 right-3 z-20">
          <ZoomControl onZoom={zoomBy} onFit={fit} fitLabel="Fit all" />
        </div>
      </div>
    </div>
  )
}
