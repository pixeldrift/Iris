import { useMemo } from 'react'
import { tint } from '../core/color'
import { pathLabel } from '../core/folders'
import { fuzzyRank } from '../core/fuzzy'
import { usageBonus, usageOf } from '../core/usage'
import type { Scope } from '../core/types'
import { useStore } from '../state/store'

export interface SearchRow {
  kind: 'folder' | 'person'
  id: string
  label: string
  hue: number
}

/** The groups and people the words in the search box could mean (from the first letter; typos allowed; `#` or `@` narrows to one kind). Taking one makes it the filter. */
export function useSearchSuggestions(query: string): SearchRow[] {
  const folders = useStore((s) => s.folders)
  const people = useStore((s) => s.people)
  const tasks = useStore((s) => s.tasks)
  const usage = useMemo(() => usageOf(tasks), [tasks])
  return useMemo(() => {
    const raw = query.trim()
    const only = raw.startsWith('#') ? 'folder' : raw.startsWith('@') ? 'person' : null
    const leaf = raw.replace(/^[#@]/, '').split('/').pop()!.trim()
    if (!leaf) return []
    const out: SearchRow[] = []
    if (only !== 'person') {
      const pool = folders.map((f) => ({ f, label: pathLabel(folders, f.id) }))
      for (const m of fuzzyRank(leaf, pool, (x) => x.f.name, 0.4, (x) => usageBonus(usage.folders.get(x.f.id))).slice(0, 3)) out.push({ kind: 'folder', id: m.f.id, label: m.label, hue: m.f.hue })
    }
    if (only !== 'folder') {
      for (const p of fuzzyRank(leaf, people.filter((p) => !p.isMe), (p) => p.name, 0.4, (p) => usageBonus(usage.people.get(p.id))).slice(0, 3)) out.push({ kind: 'person', id: p.id, label: p.name, hue: p.hue })
    }
    return out
  }, [query, folders, people, usage])
}

export const scopeOf = (r: SearchRow): Scope => (r.kind === 'folder' ? { type: 'folder', id: r.id } : { type: 'person', id: r.id })

export function SearchSuggestions({ rows, cursor, onTake, onHover }: { rows: SearchRow[]; cursor: number; onTake: (r: SearchRow) => void; onHover: (i: number) => void }) {
  if (!rows.length) return null
  return (
    <ul role="listbox" aria-label="Filter suggestions" className="glass glass-strong absolute inset-x-0 top-full z-40 mt-1 rounded-2xl p-1.5 shadow-xl">
      {rows.map((r, i) => (
        <li key={r.kind + r.id} role="presentation">
          <button
            type="button"
            role="option"
            aria-selected={i === cursor}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onTake(r)}
            onMouseEnter={() => onHover(i)}
            className={`flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-sm transition ${i === cursor ? 'bg-lilac-100/90' : ''}`}
          >
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: tint(r.hue, 60, 72) }} />
            <span className="truncate">
              {r.kind === 'person' ? '@' : ''}
              {r.label}
            </span>
            <span className="ml-auto shrink-0 text-[0.65rem] text-ink-faint">{i === 0 ? 'Tab · ' : ''}filter</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
