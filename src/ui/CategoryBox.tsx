import { useState } from 'react'

/** A steady colour for a category, from its name (so Family is always the same one). */
const hueOf = (name: string) => {
  let h = 0
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) % 360
  return h
}

/**
 * A person's categories as toggles: every category there is, tapped on and off. One with a coloured outline is on; the solid one is the primary,
 * where the sidebar lists the person (the first of `value`; with several on, a line below changes which). New ones are made with + New.
 */
export function CategoryBox({ value, options, onChange }: { value: string[]; options: string[]; onChange: (next: string[]) => void }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const lc = (s: string) => s.toLowerCase()
  const at = (c: string) => value.findIndex((v) => lc(v) === lc(c))
  const all = [...options, ...value.filter((v) => !options.some((o) => lc(o) === lc(v)))]
  const toggle = (c: string) => onChange(at(c) >= 0 ? value.filter((v) => lc(v) !== lc(c)) : [...value, c])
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
              title={primary ? 'The sidebar lists them under this' : undefined}
              onClick={() => toggle(c)}
              className={`rounded-full px-2.5 py-1 text-xs transition ${on ? '' : 'bg-white/50 text-ink-soft hover:bg-white/80'}`}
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
      {value.length > 1 && (
        <label className="mt-1.5 flex items-center gap-2 text-[0.7rem] text-ink-faint">
          Sidebar lists them under
          <select value={value[0]} onChange={(e) => onChange([e.target.value, ...value.filter((v) => v !== e.target.value)])} aria-label="Sidebar category" className="well rounded-lg px-1.5 py-0.5 text-xs text-ink">
            {value.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
