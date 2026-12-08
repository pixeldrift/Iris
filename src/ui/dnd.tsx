import { useCallback, useRef } from 'react'
import { create } from 'zustand'
import { lifter } from './lift'
import { HOLD_MS, HOLD_SLOP } from './holdRule'

/**
 * One pointer-based drag system for the whole app (mouse, pen and touch).
 * Anything with `data-drop="kind:value"` is a drop target; the store's
 * `dropTask` decides what each kind means. Folder rows reuse it to re-parent.
 */
export interface Payload {
  type: 'task' | 'folder' | 'section' | 'person' | 'item'
  id: string
}

interface DndState {
  drag: { payload: Payload; label: string; ghost: boolean; x: number; y: number } | null
  over: string | null
  /** Height of the lifted item, so a list can open a gap that size. */
  liftH: number
}

export const useDnd = create<DndState>(() => ({ drag: null, over: null, liftH: 0 }))

export function targetAt(x: number, y: number): string | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const t = (el as HTMLElement).closest?.('[data-drop]') as HTMLElement | null
    if (t?.dataset.drop) return t.dataset.drop
  }
  return null
}

export interface DragEnd {
  target: string | null
  x: number
  y: number
}

interface Options {
  payload: Payload
  label: string
  /** Show a floating chip under the pointer (off for things that move themselves). */
  ghost?: boolean | ((x: number, y: number) => boolean)
  /** The element to pick up: a lifted copy follows the pointer and the original fades. */
  lift?: () => HTMLElement | null
  /** Give the lifted copy a solid background, so text underneath can't show through it. */
  liftOpaque?: boolean
  /** The lifted copy stays at the item's own left edge (only its height follows the pointer). */
  lockX?: boolean
  /** Which drop target is under the pointer (default: nearest `data-drop`). */
  resolve?: (x: number, y: number) => string | null
  /** Touch must start from a handle so scrolling still works. */
  touchNeedsHandle?: boolean
  /** With `touchNeedsHandle`: a finger resting on the card (not just the handle) for a moment also picks it up; moving sooner scrolls as usual. */
  touchHold?: boolean
  onStart?: () => void
  onMove?: (x: number, y: number, dx: number, dy: number) => void
  onEnd?: (e: DragEnd) => void
  onClick?: (e: PointerEvent) => void
}

/** True while a held finger is carrying something: the page must not scroll under it. */
let holding = false
window.addEventListener('touchmove', (e) => holding && e.cancelable && e.preventDefault(), { passive: false })
window.addEventListener('touchend', () => (holding = false), { passive: true })
window.addEventListener('touchcancel', () => (holding = false), { passive: true })

/** Set while a press on a progress bar is being used as a slider, so the item under it is not picked up as well (see progressSlide). */
export const slideClaim = { active: false }

export function usePointerDrag(opts: Options) {
  const optsRef = useRef(opts)
  optsRef.current = opts

  return useCallback((e: React.PointerEvent, isHandle = false) => {
    if (e.button !== 0) return
    const o = optsRef.current
    const sx = e.clientX
    const sy = e.clientY
    const t0 = Date.now()

    // Touch on a card body must keep scrolling: only a plain tap is handled, or a press-and-hold if asked for.
    const touchBody = e.pointerType === 'touch' && o.touchNeedsHandle && !isHandle
    if (touchBody && !o.touchHold) {
      const up = (ev: PointerEvent) => {
        window.removeEventListener('pointerup', up)
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8 && Date.now() - t0 < 600) optsRef.current.onClick?.(ev)
      }
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', () => window.removeEventListener('pointerup', up), { once: true })
      return
    }
    let started = false
    let lifted = false
    // an item picked up by press-and-hold is raised off the page the moment the hold succeeds, before it has moved at all
    let grabbed: HTMLElement | null = null
    const drop = () => {
      grabbed?.classList.remove('grabbed')
      grabbed = null
    }

    const move = (ev: PointerEvent) => {
      if (slideClaim.active && !started) return
      const dx = ev.clientX - sx
      const dy = ev.clientY - sy
      if (!started) {
        if (Math.hypot(dx, dy) < 5) return
        started = true
        drop()
        document.body.classList.add('dragging')
        const src = optsRef.current.lift?.()
        if (src) {
          lifted = true
          lifter.begin(src, sx, sy, `${optsRef.current.payload.type}:${optsRef.current.payload.id}`, !!optsRef.current.liftOpaque, !!optsRef.current.lockX)
          useDnd.setState({ liftH: src.offsetHeight })
        }
        optsRef.current.onStart?.()
      }
      const cur = optsRef.current
      if (lifted) lifter.move(ev.clientX, ev.clientY)
      useDnd.setState({
        drag: { payload: cur.payload, label: cur.label, ghost: lifted ? false : typeof cur.ghost === 'function' ? cur.ghost(ev.clientX, ev.clientY) : (cur.ghost ?? true), x: ev.clientX, y: ev.clientY },
        over: (cur.resolve ?? targetAt)(ev.clientX, ev.clientY),
      })
      cur.onMove?.(ev.clientX, ev.clientY, dx, dy)
    }
    const finish = (ev: PointerEvent, cancelled: boolean) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      document.body.classList.remove('dragging')
      drop()
      const cur = optsRef.current
      if (started) {
        // the browser still sends a click after a drag: swallow it
        const swallow = (c: Event) => c.stopPropagation()
        window.addEventListener('click', swallow, { capture: true, once: true })
        window.setTimeout(() => window.removeEventListener('click', swallow, true), 50)
        const target = cancelled ? null : (cur.resolve ?? targetAt)(ev.clientX, ev.clientY)
        // apply the drop first, then clear the drag, so lists re-render once and neighbors can glide
        cur.onEnd?.({ target, x: ev.clientX, y: ev.clientY })
        useDnd.setState({ drag: null, over: null, liftH: 0 })
        if (lifted) lifter.end(target, ev.clientX, ev.clientY)
      } else {
        useDnd.setState({ drag: null, over: null, liftH: 0 })
      }
      if (!started && !cancelled && !slideClaim.active) {
        cur.onClick?.(ev)
      }
    }
    const up = (ev: PointerEvent) => finish(ev, false)
    const cancel = (ev: PointerEvent) => finish(ev, true)
    const arm = () => {
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', cancel)
    }
    if (!touchBody) return arm()

    // press-and-hold on a card: a still finger picks it up (a tiny buzz says so); a moving one is scrolling
    const abandon = () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointermove', early)
      window.removeEventListener('pointerup', earlyUp)
      window.removeEventListener('pointercancel', abandon)
    }
    const early = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > HOLD_SLOP) abandon()
    }
    const earlyUp = (ev: PointerEvent) => {
      abandon()
      if (Date.now() - t0 < 600 && !slideClaim.active) optsRef.current.onClick?.(ev)
    }
    const timer = window.setTimeout(() => {
      abandon()
      if (slideClaim.active) return
      holding = true
      navigator.vibrate?.(8)
      grabbed = optsRef.current.lift?.() ?? null
      grabbed?.classList.add('grabbed')
      arm()
    }, HOLD_MS)
    window.addEventListener('pointermove', early)
    window.addEventListener('pointerup', earlyUp)
    window.addEventListener('pointercancel', abandon)
  }, [])
}

/** Props + live state for a drop target. */
export function useDropTarget(id: string) {
  const over = useDnd((s) => s.over === id)
  // only things that can actually be dropped on light up; moving a folder or section leaves the rest alone
  const active = useDnd((s) => s.drag?.payload.type === 'task')
  return { over, active, props: { 'data-drop': id } as const }
}

export function DragLayer() {
  const drag = useDnd((s) => s.drag)
  if (!drag || !drag.ghost) return null
  return (
    <div
      className="pointer-events-none fixed z-[var(--z-drag)] max-w-[220px] truncate rounded-full border border-white/70 bg-white/80 px-3.5 py-1.5 text-sm text-ink shadow-[0_8px_30px_rgba(132,83,180,0.28)] backdrop-blur-md"
      style={{ left: drag.x + 12, top: drag.y + 12 }}
    >
      {drag.label}
    </div>
  )
}
