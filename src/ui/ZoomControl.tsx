import { useRef } from 'react'
import { IconZoom } from './icons'
import { Tip } from './Tip'

const STEP = 1.35
const MOVED = 6

/**
 * Two magnifying glasses, - and +. A tap steps the zoom; holding and dragging on either one scrubs it
 * continuously: up or right zooms in, down or left zooms out.
 */
export function ZoomControl({
  onZoom,
  className = '',
  percent,
  onReset,
  resetLabel = 'Reset zoom',
  nudge = false,
}: {
  onZoom: (factor: number) => void
  className?: string
  /** How far in the view is, as a percent of its usual size. Shown between the two glasses. */
  percent?: number
  /** What tapping the percent does: fit everything where the view has that, or go back to the usual size where it does not. */
  onReset?: () => void
  /** Said in the tooltip and to screen readers ("Fit all", "Reset size"). */
  resetLabel?: string
  /** Something is out of view: the percent lights up as the way back. */
  nudge?: boolean
}) {
  const drag = useRef<{ x: number; y: number; lx: number; ly: number; moved: boolean } | null>(null)

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false }
  }
  const move = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < MOVED) return
    d.moved = true
    // up and right are "more": every pixel travelled is a small, steady slice of zoom
    const step = e.clientX - d.lx - (e.clientY - d.ly)
    d.lx = e.clientX
    d.ly = e.clientY
    if (step) onZoom(Math.exp(step * 0.012))
  }
  const up = (factor: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    drag.current = null
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    if (d && !d.moved) onZoom(factor)
  }

  const btn = 'glass-soft grid h-9 w-9 touch-none select-none place-items-center rounded-full text-ink-soft transition hover:bg-white/80 active:scale-95'
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <Tip label="Zoom out">
        <button aria-label="Zoom out" onPointerDown={down} onPointerMove={move} onPointerUp={up(1 / STEP)} onPointerCancel={() => (drag.current = null)} className={btn}>
          <IconZoom plus={false} size={19} />
        </button>
      </Tip>
      {percent !== undefined && (
        <Tip label={`${resetLabel} (now ${percent}%)`}>
          <button
            aria-label={`${resetLabel} (zoom ${percent}%)`}
            onPointerDown={(e) => e.stopPropagation()} // (a canvas under it must not take hold of the pointer and swallow the tap)
            onClick={onReset}
            className={`relative grid h-9 min-w-[3.1rem] !w-auto select-none place-items-center rounded-full px-2.5 text-xs font-medium tabular-nums transition active:scale-95 ${nudge ? 'bg-lilac-500 text-white shadow-md shadow-lilac-500/40' : 'glass-soft text-ink-soft hover:bg-white/80'}`}
          >
            {percent}%
            {nudge && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-rose-soft" />}
          </button>
        </Tip>
      )}
      <Tip label="Zoom in">
        <button aria-label="Zoom in" onPointerDown={down} onPointerMove={move} onPointerUp={up(STEP)} onPointerCancel={() => (drag.current = null)} className={btn}>
          <IconZoom plus size={19} />
        </button>
      </Tip>
    </div>
  )
}
