import type { Person } from '../../core/types'
import { openPerson } from '../PeopleDialogs'
import { IconInfo } from '../icons'
import { Avatar } from '../shared'

/**
 * A person's picture in the sidebar: the one place on their row that opens their card. The rest of the row (the name) shows their tasks,
 * so each tap does one clear thing. The button is larger than the picture so a finger can find it.
 */
export function CardButton({ person, className = '' }: { person: Person; className?: string }) {
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        openPerson({ id: person.id })
      }}
      aria-label={`Open ${person.name}’s card`}
      title="Open card"
      className="-m-1 shrink-0 rounded-full p-1 transition hover:bg-lilac-100/80 hover:ring-2 hover:ring-lilac-300/60 active:scale-95"
    >
      <Avatar person={person} size={18} className={className} />
    </button>
  )
}

/** The "i" at the end of a person's row, in the column where a group has its options button: opens their card. */
export function InfoButton({ person }: { person: Person }) {
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        openPerson({ id: person.id })
      }}
      aria-label={`Open card for ${person.name}`}
      title="Open card"
      className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white/60 text-ink-soft shadow-[inset_0_0_0_1px_rgba(255,255,255,0.8),0_1px_2px_rgba(80,50,130,0.12)] transition hover:bg-white/90 hover:text-lilac-700 active:scale-95"
    >
      <IconInfo size={14} />
    </button>
  )
}
