import { useRef, useState } from 'react'

/** A steady colour for a category, from its name (so Family is always the same one). */
const hueOf = (name: string) => {
  let h = 0
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) % 360
  return h
}

/**
 * A person's categories as toggles: every category there is, tapped on and off. One with a coloured outline is on; the solid one is the primary,
 * where the sidebar lists the person (the first of `value`): double-tap or press and hold a chip to make it the primary. New ones are made with + New.
 */
export function CategoryBox({ value, options, onChange }: { value: string[]; options: string[]; onChange: (next: string[]) => void }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const lc = (s: string) => s.toLowerCase()
  const lastTap = useRef<{ c: string; t: number } | null>(null)
  const held = useRef(false)
  const timer = useRef(0)
  const makePrimary = (c: string) => onChange([c, ...value.filter((v) => lc(v) !== lc(c))])
  const at = (c: string) => value.findIndex((v) => lc(v) === lc(c))
  const all = [...options, ...value.filter((v) => !options.some((o) => lc(o) === lc(v)))]
  const tap = (c: string) => {
    if (held.current) return void (held.current = false) // (the press that made it primary is not also a tap)
    const now = Date.now()
    const again = lastTap.current && lastTap.current.c === c && now - lastTap.current.t < 400
    lastTap.current = again ? null : { c, t: now }
    if (again) return makePrimary(c) // a second quick tap: on, and first
    onChange(at(c) >= 0 ? value.filter((v) => lc(v) !== lc(c)) : [...value, c])
  }
  const press = (e: React.PointerEvent, c: string) => {
    if (e.button !== 0) return
    const sx = e.clientX
    const sy = e.clientY
    held.current = false
    window.clearTimeout(timer.current)
    const cancel = () => {
      window.clearTimeout(timer.current)
      window.removeEventListener('pointerup', cancel)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('pointermove', slip)
    }
    const slip = (ev: PointerEvent) => Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10 && cancel()
    timer.current = window.setTimeout(() => {
      held.current = true
      makePrimary(c)
      cancel()
    }, 450)
    window.addEventListener('pointerup', cancel)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('pointermove', slip)
  }
  const done = () => {
    const c = name.trim()
    if (c && at(c) < 0) onChange([...value, all.find((o) => lc(o) === lc(c)) ?? c])
    setAdding(false)
    setName('')
  }
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        {all.map((c) => {
          const i = at(c)
          const on = i >= 0
          const primary = i === 0
          const h = hueOf(c)
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              title={primary ? 'The sidebar lists them under this' : on ? 'Double-tap or hold to list them under this in the sidebar' : undefined}
              onPointerDown={(e) => press(e, c)}
              onClick={() => tap(c)}
              className={`touch-manipulation select-none rounded-full px-2.5 py-1 text-xs transition ${on ? '' : 'bg-white/50 text-ink-soft hover:bg-white/80'}`}
              style={
                primary
                  ? { background: `hsl(${h} 58% 56%)`, color: '#fff', boxShadow: `inset 0 0 0 2px hsl(${h} 58% 56%)` }
                  : on
                    ? { color: `hsl(${h} 45% 34%)`, background: `hsl(${h} 70% 96% / .7)`, boxShadow: `inset 0 0 0 2px hsl(${h} 58% 62%)` }
                    : undefined
              }
            >
              {c}
            </button>
          )
        })}
        {adding ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={done}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation()
                setName('')
                setAdding(false)
              }
              if (e.key === 'Enter') {
                e.preventDefault()
                e.stopPropagation()
                done()
              }
            }}
            placeholder="New category"
            aria-label="New category"
            className="well w-32 rounded-full px-3 py-1 text-xs"
          />
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="rounded-full border border-lilac-300 bg-lilac-100/70 px-3 py-1 text-xs font-medium text-lilac-700 shadow-sm transition hover:border-lilac-400 hover:bg-lilac-100">
            + New
          </button>
        )}
      </div>
      {/* always there, so the form does not shift under a finger that is tapping twice */}
      <p className="mt-1.5 text-[0.7rem] text-ink-faint">Tap to turn on or off. The solid one is where the sidebar lists them: double-tap or hold a chip to change it.</p>
    </div>
  )
}
