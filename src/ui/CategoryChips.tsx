import { useRef, useState } from 'react'

/** The look of a category chip: the first (the one the sidebar lists a person under) has a thicker border. */
export const categoryChip = (primary: boolean) =>
  `rounded-full bg-lilac-100 px-2.5 py-1 text-xs text-lilac-700 ${primary ? 'font-medium shadow-[inset_0_0_0_2px_rgb(var(--lr-500))]' : 'shadow-[inset_0_0_0_1px_rgb(var(--lr-300))]'}`

/**
 * A person's categories, in the order that matters (the first is where the sidebar lists them): carried to a new place like the tags on a task,
 * or moved with the left and right arrow keys. Tapping one takes it off. The categories they don't have yet are offered after them.
 */
export function CategoryChips({ value, options, onChange, extra }: { value: string[]; options: string[]; onChange: (next: string[]) => void; extra?: React.ReactNode }) {
  const [moving, setMoving] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const was = useRef<string[]>(value)
  const moved = useRef(false)
  const lc = (s: string) => s.toLowerCase()
  const free = options.filter((o) => !value.some((v) => lc(v) === lc(o)))

  const down = (e: React.PointerEvent<HTMLButtonElement>, c: string) => {
    if (e.button !== 0 || value.length < 2) return
    const sx = e.clientX
    const sy = e.clientY
    const el = e.currentTarget
    let order = value
    moved.current = false
    const move = (ev: PointerEvent) => {
      if (!moved.current && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return
      if (!moved.current) {
        moved.current = true
        setMoving(c)
        was.current = value
      }
      // the chip under the finger (or the nearest one) is where this goes
      const chips = [...(box.current?.querySelectorAll<HTMLElement>('[data-cat-chip]') ?? [])]
      let best = -1
      let bestD = Infinity
      chips.forEach((chip, i) => {
        const r = chip.getBoundingClientRect()
        const d = Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2))
        if (d < bestD) (bestD = d), (best = i)
      })
      const from = order.findIndex((x) => lc(x) === lc(c))
      if (best < 0 || best === from) return
      const next = [...order]
      next.splice(best, 0, ...next.splice(from, 1))
      order = next
      onChange(next)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setMoving(null)
      el.releasePointerCapture?.(e.pointerId)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const key = (e: React.KeyboardEvent, i: number) => {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    const to = i + by
    if (!by || to < 0 || to >= value.length) return
    e.preventDefault()
    const next = [...value]
    next.splice(to, 0, ...next.splice(i, 1))
    onChange(next)
    requestAnimationFrame(() => box.current?.querySelectorAll<HTMLElement>('[data-cat-chip]')[to]?.focus())
  }

  return (
    <div ref={box} className="flex flex-wrap items-center gap-1.5">
      {value.map((c, i) => (
        <button
          key={c}
          type="button"
          data-cat-chip
          aria-label={`${c}${i === 0 ? ' (listed under this in the sidebar)' : ''}: tap to remove, drag or use the arrow keys to reorder`}
          title={i === 0 ? 'The sidebar lists them under this. Tap to remove; drag to reorder.' : 'Tap to remove; drag to reorder.'}
          onPointerDown={(e) => down(e, c)}
          onClick={() => {
            if (moved.current) return void (moved.current = false)
            onChange(value.filter((x) => x !== c))
          }}
          onKeyDown={(e) => key(e, i)}
          className={`touch-none select-none transition ${categoryChip(i === 0)} ${value.length > 1 ? 'cursor-grab' : ''} ${moving === c ? 'opacity-60' : ''}`}
        >
          {c}
        </button>
      ))}
      {free.map((o) => (
        <button key={o} type="button" onClick={() => onChange([...value, o])} className="rounded-full bg-white/50 px-2.5 py-1 text-xs text-ink-soft transition hover:bg-white/80">
          {o}
        </button>
      ))}
      {extra}
    </div>
  )
}
