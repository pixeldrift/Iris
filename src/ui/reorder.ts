import { useRef, useState } from 'react'
import { HOLD_MS, HOLD_SLOP } from './holdRule'

/**
 * Reordering the items of a grid by dragging one onto another: HTML drag and drop with a mouse, and press-and-hold-then-drag on touch (the
 * long press is what tells it apart from a scroll or a tap). Items carry `data-reorder-index`. `consumedClick()` is true once right after
 * a drop, so the click that follows it can be ignored.
 */
export function useReorderGrid(onReorder: (from: number, to: number) => void) {
  const grid = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null)
  const hold = useRef<number | null>(null)
  const touching = useRef<{ from: number; to: number } | null>(null)
  const swallow = useRef(false)
  const start = useRef({ x: 0, y: 0 })

  const reset = () => {
    if (hold.current !== null) window.clearTimeout(hold.current)
    hold.current = null
    touching.current = null
    setDrag(null)
  }
  const drop = (from: number, to: number) => {
    onReorder(from, to)
    swallow.current = true
    window.setTimeout(() => (swallow.current = false), 0)
  }
  const finishTouch = () => {
    const t = touching.current
    reset()
    if (t) drop(t.from, t.to)
  }

  const gridProps = {
    ref: grid,
    onPointerMove: (e: React.PointerEvent) => {
      const t = touching.current
      // a finger that moves before it has been held long enough is scrolling: it never picks anything up (the shared rule, see holdRule.ts)
      if (!t && hold.current !== null && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > HOLD_SLOP) {
        window.clearTimeout(hold.current)
        hold.current = null
      }
      if (!t) return
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-reorder-index]')
      if (!over) return
      t.to = Number(over.dataset.reorderIndex)
      setDrag({ from: t.from, to: t.to })
    },
    onPointerUp: finishTouch,
    onPointerCancel: finishTouch,
  }
  const itemProps = (i: number) => ({
    'data-reorder-index': i,
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', String(i))
      setDrag({ from: i, to: i })
    },
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setDrag((d) => (d ? { ...d, to: i } : d))
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      drop(Number(e.dataTransfer.getData('text/plain')), i)
      setDrag(null)
    },
    onDragEnd: () => setDrag(null),
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType !== 'touch') return
      start.current = { x: e.clientX, y: e.clientY }
      hold.current = window.setTimeout(() => {
        hold.current = null
        navigator.vibrate?.(8)
        touching.current = { from: i, to: i }
        setDrag({ from: i, to: i })
        grid.current?.setPointerCapture(e.pointerId)
      }, HOLD_MS)
    },
    onPointerUp: () => {
      if (hold.current !== null) window.clearTimeout(hold.current)
      hold.current = null
    },
  })
  return { drag, gridProps, itemProps, consumedClick: () => swallow.current && !(swallow.current = false) }
}
