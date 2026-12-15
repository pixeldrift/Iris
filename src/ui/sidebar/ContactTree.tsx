import type { Person } from '../../core/types'
import { hasPart, pickOnly } from '../../core/scope'
import { sidebarGroups } from '../../core/people'
import { useStore } from '../../state/store'
import { useDropTarget } from '../dnd'
import { IconBook, IconHeart } from '../icons'
import { CardButton } from './CardButton'
import { Tip } from '../Tip'
import { Count, Collapse, Disclosure, rowBase } from './parts'
import { useFilterPress } from './filterPress'

// open or shut, remembered with the sidebar's other folded sections (the address book starts shut, so its id marks "open")
const OPEN = 'contacts-open'
const groupId = (name: string) => `contacts:${name}`

/** One person in the opened address book: filters by them when pressed, and takes a task dropped on them, like a favorite. */
function ContactRow({ person, count }: { person: Person; count: number }) {
  const scope = useStore((s) => s.scope)
  const setScope = useStore((s) => s.setScope)
  const toggleFavorite = useStore((s) => s.togglePersonFavorite)
  const { over, active, props } = useDropTarget(`person:${person.id}`)
  const part = { type: 'person' as const, id: person.id }
  const on = hasPart(scope, part)
  const press = useFilterPress(part)
  const others = (person.categories ?? []).length - 1
  return (
    <div className="pl-4">
    <div
      {...props}
      data-lift-id={`person:${person.id}`}
      onPointerDown={press.down}
      onPointerUp={press.cancel}
      onPointerCancel={press.cancel}
      onClick={(e) => !press.click(e) && setScope(pickOnly(scope, part))}
      className={`${rowBase} cursor-pointer ${on ? 'bg-white/70 font-medium text-lilac-700' : 'hover:bg-white/45'} ${over ? 'scale-[1.02] bg-lilac-200/80 ring-2 ring-lilac-400/60' : active ? 'ring-1 ring-lilac-300/50' : ''}`}
    >
      <CardButton person={person} />
      <span className="truncate">{person.name}</span>
      {others > 0 && (
        <span title={`Also in ${(person.categories ?? []).filter((c) => c !== (person.primaryCategory ?? person.categories?.[0])).join(', ')}`} className="shrink-0 rounded-full bg-lilac-100/80 px-1.5 text-[0.65rem] text-lilac-700">
          +{others}
        </span>
      )}
      <Count n={count} />
      <span aria-hidden className="w-6 shrink-0" />
      <span className="flex w-5 shrink-0 justify-center">
        <Tip label={person.favorite ? 'Remove from favorites' : 'Add to favorites'}>
          <button
            onClick={(e) => {
              e.stopPropagation()
              toggleFavorite(person.id)
            }}
            aria-label={person.favorite ? `Remove ${person.name} from favorites` : `Add ${person.name} to favorites`}
            className={`rounded-md p-0.5 transition hover:text-lilac-600 ${person.favorite ? 'text-lilac-500' : 'text-ink-faint [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100'}`}
          >
            <IconHeart size={13} filled={person.favorite} />
          </button>
        </Tip>
      </span>
    </div>
    </div>
  )
}

/** The address book row, with an arrow that opens everyone in it under their category (the row itself still opens the address book page). */
export function ContactTree({ people, counts }: { people: Person[]; counts: (id: string) => number }) {
  const scope = useStore((s) => s.scope)
  const setScope = useStore((s) => s.setScope)
  const shut = useStore((s) => s.sidebar.collapsed)
  const toggle = useStore((s) => s.toggleSection)
  const open = shut.includes(OPEN)
  const order = useStore((s) => s.settings.categoryOrder)
  const groups = sidebarGroups(people, order)
  return (
    <div>
      <div className={`${rowBase} ${scope.type === 'contacts' ? 'bg-white/70 font-medium text-lilac-700' : 'text-ink hover:bg-white/45'}`}>
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? 'Fold the address book' : 'Open the address book here'}
          onClick={() => toggle(OPEN)}
          className="-ml-1 grid h-5 w-5 shrink-0 place-items-center rounded-md text-ink-faint transition hover:bg-white/60 hover:text-lilac-600"
        >
          <Disclosure open={open} size={14} />
        </button>
        <button type="button" onClick={() => setScope({ type: 'contacts' })} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
          <span className="text-lilac-500">
            <IconBook />
          </span>
          <span className="truncate">Address book</span>
          <Count n={people.length} />
        </button>
        <span aria-hidden className="w-6 shrink-0" />
        <span aria-hidden className="w-5 shrink-0" />
      </div>
      <Collapse open={open}>
        {groups.map((g) => {
          const isShut = shut.includes(groupId(g.name))
          return (
            <div key={g.name}>
              <div className="pl-2">
                <button type="button" aria-expanded={!isShut} onClick={() => toggle(groupId(g.name))} className={`${rowBase} text-[0.78rem] uppercase tracking-[0.1em] text-ink-faint hover:text-ink`}>
                  <Disclosure open={!isShut} size={12} />
                  <span className="truncate">{g.name}</span>
                  <Count n={g.members.length} />
                  <span aria-hidden className="w-6 shrink-0" />
                  <span aria-hidden className="w-5 shrink-0" />
                </button>
              </div>
              <Collapse open={!isShut}>
                {g.members.map((p) => (
                  <ContactRow key={p.id} person={p} count={counts(p.id)} />
                ))}
              </Collapse>
            </div>
          )
        })}
        {!groups.length && <p className="px-3 py-1.5 text-sm text-ink-faint">No one in your address book yet.</p>}
      </Collapse>
    </div>
  )
}
