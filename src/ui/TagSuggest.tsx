/**
 * The groups and people a #tag or @name being typed could be, as the person types it (from the first letter; typos allowed). Shared by the boxes that
 * read tags out of a line: the New dialog and the List view's quick add. Tab takes the first.
 */
export interface TagSuggestion {
  label: string
  /** The whole line as it would become if this one were taken. */
  text: string
}

export function TagSuggestions({ items, onTake }: { items: TagSuggestion[]; onTake: (text: string) => void }) {
  if (!items.length) return null
  return (
    <div role="listbox" aria-label="Suggestions" className="glass glass-strong absolute inset-x-0 top-full z-30 mt-1 rounded-2xl p-1.5 shadow-xl">
      {items.map((s, i) => (
        <button key={s.label} type="button" role="option" aria-selected={i === 0} onMouseDown={(e) => e.preventDefault()} onClick={() => onTake(s.text)} className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-sm transition hover:bg-lilac-100/80 ${i === 0 ? 'bg-lilac-100/60' : ''}`}>
          <span className="truncate">{s.label}</span>
          {i === 0 && <span className="ml-auto text-[0.65rem] text-ink-faint">Tab</span>}
        </button>
      ))}
    </div>
  )
}
