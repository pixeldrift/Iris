import { useRef } from 'react'
import { slideClaim } from './dnd'
import { holdPlace, releasePlace } from './slideHold'
import { HOLD_MS, HOLD_SLOP } from './holdRule'
import { isDoneNow } from '../core/recurrence'
import { goalOf } from '../core/goal'
import { hasProgress, percentOfCount, progressOf } from '../core/progress'
import type { Task } from '../core/types'
import { useStore } from '../state/store'

/** Whether a task's bar can be dialled by hand (not when it is worked out from a checklist's entries or the times of a goal). */
export const canSlide = (t: Task) => hasProgress(t.kind) && !(t.kind === 'list' && t.listStyle === 'check' && t.items.length > 0) && !goalOf(t)

/** A value 0 to 1 for a pointer position, and (for a curved bar) the direction of the bar there. */
export interface Measure {
  value: (x: number, y: number) => number
  /** The unit direction of the bar at a point. */
  along: (x: number, y: number) => [number, number]
}

/** How far a press has to move before it is read, and how closely that move has to follow the bar. */
const READ_AT = 5
const FOLLOW = 0.85

/**
 * A mini slider laid over a thin progress bar. The strip is generous (a fingertip tall on a touch screen), and it is kept from being
 * triggered by accident in other ways: only a press on the strip counts, a mouse must first move along the bar (within about 30° of it),
 * and a finger must rest first, like picking an item up (the bar then swells and shows its percent: that is the signal to drag; a
 * finger that moves before that is the row's own swipe or a scroll). Anything else (a tap, a move across the bar, a swipe) does nothing to the progress and is the item's own. `measure` is read when the press begins, as bubbles move and scale.
 */
export function useSlide(task: Task, measure: () => Measure, onSliding?: (v: number | null) => void): ((e: React.PointerEvent) => void) | null {
  const setProgress = useStore((s) => s.setProgress)
  const setTally = useStore((s) => s.setTally)
  const taskRef = useRef(task)
  taskRef.current = task
  if (!canSlide(task) || isDoneNow(task)) return null
  return (e: React.PointerEvent) => {
    if (e.button !== 0) return
    // (not stopped here: a tap, or a move that does not follow the bar, is the item's own, and its drag starts as usual)
    const sx = e.clientX, sy = e.clientY
    const touch = e.pointerType === 'touch'
    const m = measure()
    const v0 = m.value(sx, sy)
    const p0 = progressOf(taskRef.current)
    let mode: 'wait' | 'slide' = 'wait'
    let last = p0
    let timer = 0
    let held = !touch // a finger has to rest first (the same hold that picks an item up), or it is scrolling
    const hush = (ev: TouchEvent) => ev.preventDefault()
    const claim = () => {
      slideClaim.active = true
    }
    if (touch) {
      timer = window.setTimeout(() => {
        held = true
        claim()
        onSliding?.(Math.round(p0)) // (the bar swells and shows its percent: it is ready to be dragged)
        window.addEventListener('touchmove', hush, { passive: false }) // (a finger that has rested and then moves is sliding, not scrolling)
        navigator.vibrate?.(8)
      }, HOLD_MS)
    }
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy
      const d = Math.hypot(dx, dy)
      if (mode === 'wait') {
        if (!held) {
          if (d > HOLD_SLOP) stop()
          return
        }
        if (d < READ_AT) return
        const [ax, ay] = m.along(sx, sy)
        if (Math.abs((dx * ax + dy * ay) / d) < FOLLOW) return stop() // across the bar, or up and down: not a slide
        mode = 'slide'
        holdPlace(taskRef.current)
        claim()
        document.body.classList.add('dragging')
      }
      let pct = Math.max(0, Math.min(100, Math.round(p0 + (m.value(ev.clientX, ev.clientY) - v0) * 100)))
      // an item count moves in whole items (shown as the rounded percent they come to)
      const tally = taskRef.current.tally
      if (tally && tally.total > 0) {
        const done = Math.max(0, Math.min(tally.total, Math.round((tally.total * pct) / 100)))
        pct = percentOfCount(done, tally.total)
        onSliding?.(pct)
        if (done !== tally.done) setTally(taskRef.current.id, { done, total: tally.total })
        return
      }
      onSliding?.(pct)
      if (pct !== last) {
        last = pct
        setProgress(taskRef.current.id, pct)
      }
    }
    let slid = false
    const stop = () => {
      window.clearTimeout(timer)
      window.removeEventListener('touchmove', hush)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', stop)
      document.body.classList.remove('dragging')
      onSliding?.(null)
      releasePlace(taskRef.current.id)
      // (after the item's own pointer-up has looked: a slide is not a tap)
      window.setTimeout(() => (slideClaim.active = false), 0)
    }
    const up = () => {
      slid = mode === 'slide'
      stop()
      if (slid) {
        const swallow = (c: Event) => c.stopPropagation()
        window.addEventListener('click', swallow, { capture: true, once: true })
        window.setTimeout(() => window.removeEventListener('click', swallow, true), 50)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop)
  }
}

/** The strip over a straight bar (see `useSlide`). */
export function SlideZone({ task, measure, className = '', onSliding }: { task: Task; measure: () => Measure; className?: string; onSliding?: (v: number | null) => void }) {
  const begin = useSlide(task, measure, onSliding)
  if (!begin) return null
  return <span aria-hidden data-progress-grab onPointerDown={begin} className={className} />
}

/** The measure for a straight horizontal bar. */
export const lineMeasure = (el: HTMLElement | null): Measure => {
  const r = el?.getBoundingClientRect()
  return { value: (x) => (r && r.width > 0 ? (x - r.left) / r.width : 0), along: () => [1, 0] }
}

/** The measure for the curved bar along the bottom of a bubble: `span` degrees of the rim, centred on the very bottom, running right to left. */
export const arcMeasure = (svg: SVGElement | null, span: number): Measure => {
  const r = svg?.getBoundingClientRect()
  const cx = r ? r.left + r.width / 2 : 0
  const cy = r ? r.top + r.height / 2 : 0
  const angle = (x: number, y: number) => {
    const deg = (Math.atan2(y - cy, x - cx) * 180) / Math.PI
    return ((deg - 90 + 540) % 360) - 180 + 90 // (near 90, the bottom, so the left of it is above 90 and the right below)
  }
  return {
    value: (x, y) => (90 + span / 2 - angle(x, y)) / span,
    along: (x, y) => {
      const a = (angle(x, y) * Math.PI) / 180
      return [Math.sin(a), -Math.cos(a)] // (running from the left end round to the right: clockwise is increasing angle, so the bar's way is decreasing)
    },
  }
}
