import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import type { Person } from '../core/types'
import { Modal } from './dialogs'
import { Avatar } from './shared'

interface Spec {
  title: string
  hint?: string
  people: Person[]
  /** Offer "Can edit / Can view" (for sharing). */
  roles: boolean
  resolve: (v: { person: Person; role: 'editor' | 'viewer' } | null) => void
}
const usePicker = create<{ spec: Spec | null }>(() => ({ spec: null }))

/** Choose someone from your address book (the right-click menu's "Other…"). Resolves null when cancelled. */
export function askPerson(opts: { title: string; hint?: string; people: Person[]; roles?: boolean }): Promise<{ person: Person; role: 'editor' | 'viewer' } | null> {
  return new Promise((resolve) => {
    usePicker.getState().spec?.resolve(null)
    usePicker.setState({ spec: { title: opts.title, hint: opts.hint, people: opts.people, roles: !!opts.roles, resolve } })
  })
}

export function PersonPickerHost() {
  const spec = usePicker((s) => s.spec)
  const [q, setQ] = useState('')
  const [role, setRole] = useState<'editor' | 'viewer'>('editor')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (spec) {
      setQ('')
      setRole('editor')
      window.setTimeout(() => input.current?.focus(), 80)
    }
  }, [spec])
  const done = (person: Person | null) => {
    spec?.resolve(person ? { person, role } : null)
    usePicker.setState({ spec: null })
  }
  const shown = (spec?.people ?? []).filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <Modal open={!!spec} onClose={() => done(null)} label={spec?.title ?? 'Choose someone'}>
      <h3 className="font-display text-xl">{spec?.title}</h3>
      {spec?.hint && <p className="mt-1 text-xs text-ink-faint">{spec.hint}</p>}
      <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the address book" placeholder="Search the address book" className="well mt-3 w-full rounded-xl px-3 py-2 text-sm" />
      {spec?.roles && (
        <label className="mt-2 flex items-center gap-2 text-xs text-ink-soft">
          They can
          <select value={role} onChange={(e) => setRole(e.target.value as 'editor' | 'viewer')} aria-label="Permission" className="well rounded-full px-2 py-1 text-xs">
            <option value="editor">edit</option>
            <option value="viewer">view</option>
          </select>
        </label>
      )}
      <ul className="mt-2 max-h-64 space-y-0.5 overflow-y-auto" aria-label="People">
        {shown.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => done(p)} className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm transition hover:bg-lilac-100/80">
              <Avatar person={p} size={24} />
              <span className="truncate">{p.name}</span>
            </button>
          </li>
        ))}
        {shown.length === 0 && <li className="px-2 py-3 text-sm text-ink-faint">{spec?.people.length ? 'Nobody matches.' : 'Nobody to choose yet.'}</li>}
      </ul>
    </Modal>
  )
}
