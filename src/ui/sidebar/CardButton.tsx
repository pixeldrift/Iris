import type { Person } from '../../core/types'
import { openPerson } from '../PeopleDialogs'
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
