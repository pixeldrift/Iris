import { useRef, useState } from 'react'
import { IconClose } from './icons'

/** A steady colour for a category, from its name (so Family is always the same one). */
const hueOf = (name: string) => {
  let h = 0
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) % 360
  return h
}

/**
 * A person's categories, made the way a task's tags are: chips in a box, each with an x to take it off, carried to a new place to reorder
 * (or the arrow keys), and a field to add one (the ones that exist are suggested as you type; a new name can be made). The first, with the
 * thicker border, is where the sidebar lists the person.
 */
export function CategoryBox({ value, options, onChange }: { value: string[]; options: string[]; onChange: (next: string[]) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [moving, setMoving] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  const lc = (s: string) => s.toLowerCase()
  const has = (c: string) => value.some((v) => lc(v) === lc(c))

  const text = q.trim()
  const free = options.filter((o) => !has(o))
  const matches = text ? free.filter((o) => lc(o).includes(lc(text))) : free
  const canMake = !!text && !options.some((o) => lc(o) === lc(text)) && !has(text)
  const rows: { label: string; make: boolean }[] = [...matches.map((label) => ({ label, make: false })), ...(canMake ? [{ label: text, make: true }] : [])]
  const take = (i: number) => {
    const r = rows[i]
    if (!r) return
    onChange([...value, r.label])
    setQ('')
    setCursor(0)
  }

  const down = (e: React.PointerEvent, c: string) => {
    if (e.button !== 0 || value.length < 2 || (e.target as HTMLElement).closest('button')) return
    const sx = e.clientX
    const sy = e.clientY
    let order = value
    moved.current = false
    const move = (ev: PointerEvent) => {
      if (!moved.current && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return
      if (!moved.current) {
        moved.current = true
        setMoving(c)
      }
      const chips = [...(box.current?.querySelectorAll<HTMLElement>('[data-cat-chip]') ?? [])]
      let best = -1
      let bestD = Infinity
      chips.forEach((chip, i) => {
        const r = chip.getBoundingClientRect()
        const d = Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2))
        if (d < bestD) (bestD = d), (best = i)
      })
      const from = order.indexOf(c)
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
    <div className="relative">
      <div ref={box} className="well flex flex-wrap items-center gap-1.5 rounded-2xl px-2.5 py-2">
        {value.map((c, i) => (
          <span
            key={c}
            data-cat-chip
            tabIndex={0}
            title={i === 0 ? 'The sidebar lists them under this. Drag to reorder.' : 'Drag to reorder.'}
            aria-label={`${c}${i === 0 ? ' (listed under this in the sidebar)' : ''}; arrow keys reorder`}
            onPointerDown={(e) => down(e, c)}
            onKeyDown={(e) => key(e, i)}
            className={`chip-bubble pop-in inline-flex select-none items-center gap-1 rounded-full py-0.5 pl-2.5 pr-1.5 text-xs transition-[opacity,box-shadow] ${value.length > 1 ? 'cursor-grab touch-none' : ''} ${i === 0 ? 'ring-2 ring-[hsl(var(--h)_55%_58%)]' : ''} ${moving === c ? 'opacity-60' : ''}`}
            style={{ ['--h' as string]: hueOf(c), ['--s' as string]: 1 }}
          >
            {c}
            <button type="button" className="rounded-full p-0.5 opacity-50 transition hover:bg-white/60 hover:opacity-100" onClick={() => onChange(value.filter((x) => x !== c))} aria-label={`Remove ${c}`}>
              <IconClose size={11} />
            </button>
          </span>
        ))}
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setCursor(0)
            setOpen(true)
          }}
          onClick={() => setOpen(true)}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setCursor((c) => Math.min(rows.length - 1, c + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setCursor((c) => Math.max(0, c - 1))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              e.stopPropagation()
              if (text) take(cursor)
            } else if (e.key === 'Backspace' && !q && value.length) onChange(value.slice(0, -1))
            else if (e.key === 'Escape' && (q || open)) {
              e.stopPropagation()
              setQ('')
              setOpen(false)
            }
          }}
          placeholder={value.length ? 'add category…' : 'Add a category…'}
          aria-label="Add category"
          className="min-w-[8ch] flex-1 bg-transparent px-1 py-0.5 text-sm outline-none placeholder:text-ink-faint"
        />
      </div>
      {open && rows.length > 0 && (
        <ul role="listbox" aria-label="Category suggestions" className="glass glass-strong pop-in absolute inset-x-0 top-full z-30 mt-1 max-h-48 overflow-y-auto rounded-2xl p-1.5 shadow-xl">
          {rows.map((r, i) => (
            <li key={r.label} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={i === cursor}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => take(i)}
                onMouseEnter={() => setCursor(i)}
                className={`flex min-h-9 w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-sm transition ${i === cursor ? 'bg-lilac-100/90' : ''}`}
              >
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: `hsl(${hueOf(r.label)} 60% 72%)` }} />
                <span className="truncate">{r.make ? <>New category “{r.label}”</> : r.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
