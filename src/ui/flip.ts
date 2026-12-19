import { useLayoutEffect, useRef } from 'react'
import { useDnd } from './dnd'
import { SPRING } from './lift'

/**
 * Neighbors glide to their new places (with the same gentle spring) when a list reorders.
 * Mark each item `data-flip="<id>"` (or `data-<attr>`). Positions are measured relative to `root`, so scrolling
 * never reads as movement, and nothing animates while a drag is previewing a gap.
 */
export function useFlip(root: React.RefObject<HTMLElement | null>, attr = 'flip') {
  const prev = useRef(new Map<string, { x: number; y: number }>())

  const measure = () => {
    const host = root.current
    const out = new Map<string, { x: number; y: number }>()
    if (!host) return out
    const hr = host.getBoundingClientRect()
    const hostAt = layoutPoint(host)
    host.querySelectorAll<HTMLElement>(`[data-${attr}]`).forEach((n) => {
      // where the item sits in the layout, not where it is drawn right now: a row mid-rise, lifted under the pointer or halfway through its own glide
      // is drawn offset by a transform, and reading that would later look like the row had moved
      const at = layoutPoint(n)
      if (at && hostAt) return void out.set(n.getAttribute(`data-${attr}`)!, { x: at.x - hostAt.x, y: at.y - hostAt.y })
      const r = n.getBoundingClientRect()
      out.set(n.getAttribute(`data-${attr}`)!, { x: r.left - hr.left, y: r.top - hr.top })
    })
    return out
  }

  // Things that resize without a render (a section folding shut) must not read as movement later.
  useLayoutEffect(() => {
    const host = root.current
    if (!host) return
    const ro = new ResizeObserver(() => {
      prev.current = measure()
    })
    ro.observe(host)
    return () => ro.disconnect()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const host = root.current
    if (!host) return
    const next = measure()
    const dragging = !!useDnd.getState().drag
    const landing = document.body.dataset.landing
    // Only a real reorder (something came, went or changed place in the order) glides. Otherwise a row that is a pixel or two off because
    // something above it settled (a chip, a line, a font) just stays where the layout put it, instead of sliding for half a second.
    const order = (m: Map<string, { x: number; y: number }>) => [...m].sort((a, b) => a[1].y - b[1].y || a[1].x - b[1].x).map(([id]) => id).join('|')
    const reordered = order(next) !== order(prev.current)
    host.querySelectorAll<HTMLElement>(`[data-${attr}]`).forEach((n) => {
      const id = n.getAttribute(`data-${attr}`)!
      const pos = next.get(id)!
      const before = prev.current.get(id)
      // the item being landed is animated by the lifted copy, not by this
      if (!before || dragging || !reordered || (landing && n.dataset.liftId === landing)) return
      const dx = before.x - pos.x
      const dy = before.y - pos.y
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], { duration: 440, easing: SPRING })
      }
    })
    prev.current = next
  })
}

/** An element's place in the page by layout alone (no transforms, no scrolling); null when the browser cannot say (fixed or hidden). */
function layoutPoint(el: HTMLElement): { x: number; y: number } | null {
  let x = 0
  let y = 0
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft
    y += n.offsetTop
    if (n !== el && getComputedStyle(n).position === 'fixed') return null
  }
  return el.offsetParent || el === document.body ? { x, y } : null
}
