import type { ReactNode } from 'react'

const Svg = ({ children, size = 18 }: { children: ReactNode; size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {children}
  </svg>
)

type P = { size?: number }
export const IconPond = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <circle cx="12" cy="12" r="7" opacity=".6" />
    <circle cx="12" cy="12" r="10.5" opacity=".3" />
  </Svg>
)
export const IconHeart = ({ filled, ...p }: P & { filled?: boolean }) => (
  <svg width={p.size ?? 18} height={p.size ?? 18} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7C19.5 15.9 12 20.5 12 20.5Z" />
  </svg>
)
export const IconBook = (p: P) => (
  <Svg {...p}>
    <path d="M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3v-12Z" />
    <circle cx="12" cy="10" r="2" />
    <path d="M8.5 15.5c.6-1.7 2-2.5 3.5-2.5s2.9.8 3.5 2.5" />
  </Svg>
)
export const IconRepeat = (p: P) => (
  <Svg {...p}>
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M8 16H3v5" />
  </Svg>
)
export const IconSearch = (p: P) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </Svg>
)
export const IconPerson = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
  </Svg>
)
/** A person with a small plus: add someone (here, to a group, which shares it with them). */
export const IconPersonAdd = (p: P) => (
  <Svg {...p}>
    <circle cx="10" cy="8.5" r="3.4" />
    <path d="M3.5 20c.7-3.5 3.2-5.3 6.5-5.3 1.2 0 2.3.2 3.2.7" />
    <path d="M18 13.5v6M15 16.5h6" />
  </Svg>
)
/** Settings: three sliders. (Kept the old name; it is no longer a gear.) */
export const IconGear = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h7M17 7h3M4 12h3M13 12h7M4 17h9M19 17h1" />
    <circle cx="14" cy="7" r="2.2" />
    <circle cx="10" cy="12" r="2.2" />
    <circle cx="16" cy="17" r="2.2" />
  </Svg>
)
export const IconSignOut = (p: P) => (
  <Svg {...p}>
    <path d="M9 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H9" />
    <path d="M14 8l4 4-4 4M18 12H9.5" />
  </Svg>
)
export const IconList = (p: P) => (
  <Svg {...p}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <circle cx="4.5" cy="6" r=".8" />
    <circle cx="4.5" cy="12" r=".8" />
    <circle cx="4.5" cy="18" r=".8" />
  </Svg>
)
export const IconBoard = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="4" width="4.67" height="16" rx="1.6" />
    <rect x="9.67" y="4" width="4.67" height="10" rx="1.6" />
    <rect x="15.83" y="4" width="4.67" height="13" rx="1.6" />
  </Svg>
)
export const IconPriority = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
    <path d="M12 3.5v17M3.5 12h17" opacity=".6" />
  </Svg>
)
export const IconCalendar = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15" rx="3" />
    <path d="M8 3v4M16 3v4M3.5 10h17" />
  </Svg>
)
export const IconTimeline = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h9M8 12h12M6 17h8" />
  </Svg>
)
export const IconPlus = (p: P) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)
export const IconChevron = (p: P) => (
  <Svg {...p}>
    <path d="m9 6 6 6-6 6" />
  </Svg>
)
export const IconMenu = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Svg>
)
export const IconClose = (p: P) => (
  <Svg {...p}>
    <path d="m6 6 12 12M18 6 6 18" />
  </Svg>
)
export const IconTrash = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
  </Svg>
)
/** Three dots in a row: "more" (a small menu of actions for this row). */
export const IconMore = (p: P) => (
  <Svg {...p}>
    <circle cx="5.5" cy="12" r="1.4" fill="currentColor" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" />
    <circle cx="18.5" cy="12" r="1.4" fill="currentColor" />
  </Svg>
)
export const IconPencil = (p: P) => (
  <Svg {...p}>
    <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
  </Svg>
)
export const IconDrift = (p: P) => (
  <Svg {...p}>
    <path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0" />
  </Svg>
)
export const IconInbox = (p: P) => (
  <Svg {...p}>
    <path d="M4 13l2.5-7h11L20 13v5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18v-5Z" />
    <path d="M4 13h5l1 2h4l1-2h5" />
  </Svg>
)
export const IconAll = (p: P) => (
  <Svg {...p}>
    <path d="M12 3c2 3 2 6 0 9 2-3 5-4 9-4-1 4-4 6-9 6 4 0 7 2 8 6-4 0-7-1-9-4 0 3-1 5-3 7-2-2-3-4-3-7-2 3-5 4-9 4 1-4 4-6 8-6-5 0-8-2-9-6 4 0 7 1 9 4-2-3-2-6 0-9Z" opacity="0" />
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 3.5c-3 3-3 14 0 17M12 3.5c3 3 3 14 0 17M3.5 12h17" opacity=".6" />
  </Svg>
)
/**
 * A faint, dotted checkmark: the hint inside an empty checkbox. The dots are placed by hand, evenly along the tick
 * (the same spacing down the short arm and along the long one, with one on the bend), rather than left to a dashed line,
 * which bunches them unevenly round the corner.
 */
const CHECK_DOTS: [number, number][] = [
  [5, 12.5],
  [7.25, 14.75],
  [9.5, 17],
  [11.875, 14.625],
  [14.25, 12.25],
  [16.625, 9.875],
  [19, 7.5],
]
export const IconCheckHint = (p: P) => (
  <Svg {...p}>
    {CHECK_DOTS.map(([x, y]) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" fill="currentColor" stroke="none" />
    ))}
  </Svg>
)
export const IconCheck = (p: P) => (
  <Svg {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Svg>
)
export const IconFolder = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 7.5a2 2 0 0 1 2-2H10l2 2.5h6.5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-9.5Z" />
  </Svg>
)
export const IconSliders = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Svg>
)
export const IconPhone = (p: P) => (
  <Svg {...p}>
    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1.5 1.5 0 0 1-1.6 1.5C10.4 20 4 13.6 3.5 5.6A1.5 1.5 0 0 1 5 4Z" />
  </Svg>
)
export const IconMail = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
    <path d="m4 8 8 6 8-6" />
  </Svg>
)
export const IconChat = (p: P) => (
  <Svg {...p}>
    <path d="M4.5 6.5a2.5 2.5 0 0 1 2.5-2.5h10a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4H7a2.5 2.5 0 0 1-2.5-2.5v-7Z" />
  </Svg>
)
/** Two sheets, one behind the other: copy. */
/** A circle with an "i": details (a person's card). */
export const IconInfo = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5" />
    <circle cx="12" cy="7.6" r="0.6" fill="currentColor" />
  </Svg>
)
/** A smaller circle tucked in front of a bigger one, a little off to the corner: size. */
export const IconSize = (p: P) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="6.5" />
    <circle cx="15.5" cy="15.5" r="4" fill="var(--color-white, #fff)" />
  </Svg>
)
/** A funnel: show only this. */
export const IconFunnel = (p: P) => (
  <Svg {...p}>
    <path d="M4 5.5h16l-6.2 7.2V19l-3.6-1.8v-4.5L4 5.5Z" />
  </Svg>
)
/** A folder with a plus: a new subgroup. */
export const IconFolderPlus = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 7.5a2 2 0 0 1 2-2H10l2 2.5h6.5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-9.5Z" />
    <path d="M12 11v5M9.5 13.5h5" />
  </Svg>
)
/** A person with a check: assign to them. */
export const IconPersonCheck = (p: P) => (
  <Svg {...p}>
    <circle cx="10" cy="8.5" r="3.4" />
    <path d="M3.5 20c.7-3.5 3.2-5.3 6.5-5.3 1.2 0 2.3.2 3.2.7" />
    <path d="m15 17.5 2.3 2.3 4-4.3" />
  </Svg>
)
/** A calendar with a plus: a new event on a day. */
export const IconCalendarPlus = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15" rx="3" />
    <path d="M8 3v4M16 3v4M3.5 10h17M12 12.5v5M9.5 15h5" />
  </Svg>
)
export const IconCopy = (p: P) => (
  <Svg {...p}>
    <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
    <path d="M15.5 8.5V6.5A2.5 2.5 0 0 0 13 4H6.5A2.5 2.5 0 0 0 4 6.5V13a2.5 2.5 0 0 0 2.5 2.5h2" />
  </Svg>
)
/** A note page with a folded corner and three lines. */
export const IconNote = (p: P) => (
  <Svg {...p}>
    <path d="M7 3.5h10a4 4 0 0 1 4 4v8.2a4 4 0 0 1-1.2 2.8l-2.5 2.5a4 4 0 0 1-2.8 1.2H7a4 4 0 0 1-4-4V7.5a4 4 0 0 1 4-4Z" />
    <path d="M15 22v-3.5a3 3 0 0 1 3-3h3M7 8.5h10M7 12h10M7 15.5h4.5" />
  </Svg>
)
export const IconThought = (p: P) => (
  <Svg {...p}>
    <path d="M7.5 15.5a3.6 3.6 0 0 1-.5-7.1A4.8 4.8 0 0 1 16.2 7a3.8 3.8 0 0 1 .7 8.5H7.5Z" />
    <circle cx="7" cy="19" r="1.2" />
    <circle cx="4.2" cy="21.2" r="0.8" />
  </Svg>
)
/** A speech bubble with a spark: "tell us something". */
export const IconFeedback = (p: P) => (
  <Svg {...p}>
    <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-7L8 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5Z" />
    <path d="M12 8.6v3.2M12 13.6v.1" />
  </Svg>
)
export const IconBell = (p: P) => (
  <Svg {...p}>
    <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5Z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
  </Svg>
)
/** A soft V with a rounded point: the app's disclosure arrow (rotate -90deg for "closed"). */
export const IconChevronDown = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M6 9.5 10.6 14a2 2 0 0 0 2.8 0L18 9.5" />
  </svg>
)

export const IconUndo = (p: P) => (
  <Svg {...p}>
    <path d="M9 14 4.5 9.5 9 5" />
    <path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" />
  </Svg>
)
export const IconZoom = ({ plus, ...p }: P & { plus: boolean }) => (
  <Svg {...p}>
    <circle cx="10.5" cy="10.5" r="6" />
    <path d="m15 15 5 5" />
    <path d={plus ? 'M8 10.5h5M10.5 8v5' : 'M8 10.5h5'} />
  </Svg>
)

/** A bubble with a shine, and a little burst: pop mode. */
export const IconPop = (p: P) => (
  <Svg {...p}>
    <circle cx="11" cy="13" r="6.2" />
    <path d="M8.2 11.2a3.4 3.4 0 0 1 2-1.6" />
    <path d="M18.5 4.5l.9-1.5M20.5 8l1.6-.4M16.6 2.8l.1-1.6" />
  </Svg>
)

/** A stopwatch: the countdown before a break. */
export const IconStopwatch = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="13.5" r="7" />
    <path d="M12 13.5V9.8M9.5 3h5M12 3v3.3M18.2 6.6l1.1-1.1" />
  </Svg>
)

/** A little controller: the pop game. */
export const IconGame = (p: P) => (
  <Svg {...p}>
    <rect x="2.5" y="7" width="19" height="10.5" rx="5" />
    <path d="M7.5 10.5v3.5M5.75 12.25h3.5" />
    <circle cx="15.5" cy="11.2" r=".7" fill="currentColor" />
    <circle cx="17.8" cy="13.4" r=".7" fill="currentColor" />
  </Svg>
)

/** A quiet mark for an item's type, shown at the top of its bubble. */
export const IconTask = (p: P) => (
  <Svg {...p}>
    <rect x="4.5" y="4.5" width="15" height="15" rx="4" />
    <path d="M9 12l2.2 2.2L15.5 9.8" />
  </Svg>
)
export function KindIcon({ kind, size = 14 }: { kind: string; size?: number }) {
  return kind === 'event' ? <IconCalendar size={size} /> : kind === 'list' ? <IconList size={size} /> : kind === 'idea' ? <IconThought size={size} /> : <IconTask size={size} />
}

export const IconChart = (p: P) => (
  <Svg {...p}>
    <path d="M5 20V12M10 20V6M15 20v-9M20 20V9" />
  </Svg>
)

/** A trophy cup: the Garden, where achievements and the numbers live. */
export const IconTrophy = (p: P) => (
  <Svg {...p}>
    <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
    <path d="M8 6H5a2 2 0 0 0 0 4h3M16 6h3a2 2 0 0 1 0 4h-3" />
    <path d="M12 13v4M8.5 20h7M10 17h4" />
  </Svg>
)

/** Two chain links: an address-book entry that is connected to someone's own account. */
export const IconLink = (p: P) => (
  <Svg {...p}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" />
  </Svg>
)

export const IconBuilding = (p: P) => (
  <Svg {...p}>
    <path d="M5 20.5V5.5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15M15 10h3a1 1 0 0 1 1 1v9.5M3.5 20.5h17" />
    <path d="M8.5 8h3M8.5 11.5h3M8.5 15h3" />
  </Svg>
)
export const IconPin = (p: P) => (
  <Svg {...p}>
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
    <circle cx="12" cy="10" r="2.3" />
  </Svg>
)
export const IconCake = (p: P) => (
  <Svg {...p}>
    <path d="M4 20.5v-6.5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6.5M3.5 20.5h17M4 16.5c2.7 1.6 5.3 1.6 8 0s5.3-1.6 8 0" />
    <path d="M12 13V9.5M12 6.2c-.9-.9-.9-1.8 0-2.7.9.9.9 1.8 0 2.7Z" />
  </Svg>
)
export const IconGlobe = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.6 2.4 3.6 5.2 3.6 8.5s-1 6.1-3.6 8.5c-2.6-2.4-3.6-5.2-3.6-8.5s1-6.1 3.6-8.5Z" />
  </Svg>
)

/** A briefcase: "business days only". */
export const IconClock = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
)
export const IconImage = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m4.5 17 4.5-4.5 3.5 3.5 3-3 4 4" />
  </Svg>
)
/** Four corner brackets round a dot: bring everything into view. */
export const IconFrameAll = (p: P) => (
  <Svg {...p}>
    <path d="M4 9V5.8A1.8 1.8 0 0 1 5.8 4H9M15 4h3.2A1.8 1.8 0 0 1 20 5.8V9M20 15v3.2a1.8 1.8 0 0 1-1.8 1.8H15M9 20H5.8A1.8 1.8 0 0 1 4 18.2V15" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
  </Svg>
)
/** Gravity: bubbles of different sizes in layers, the big ones highest. */
export const IconGravity = (p: P) => (
  <Svg {...p}>
    <circle cx="8" cy="7" r="3.4" />
    <circle cx="17" cy="9.5" r="2.4" />
    <circle cx="6" cy="16" r="1.9" />
    <circle cx="12" cy="17" r="1.4" />
    <circle cx="18" cy="17.4" r="1" />
    <path d="M3.5 12.2h17" strokeDasharray="1.2 2.2" strokeLinecap="round" opacity="0.6" />
  </Svg>
)
/** Things being tidied into a neat arrangement: four tiles in a grid, with a little sparkle. */
export const IconTidy = (p: P) => (
  <Svg {...p}>
    <rect x="4" y="4" width="7" height="7" rx="1.8" />
    <rect x="13" y="4" width="7" height="7" rx="1.8" />
    <rect x="4" y="13" width="7" height="7" rx="1.8" />
    <path d="M16.5 14v6M13.5 17h6" strokeLinecap="round" />
  </Svg>
)
/** A bubble level: a tube with the bubble in the middle. */
export const IconLevel = (p: P) => (
  <Svg {...p}>
    <rect x="2.8" y="8" width="18.4" height="8" rx="4" />
    <circle cx="12" cy="12" r="2" />
    <path d="M8.6 10v4M15.4 10v4" />
  </Svg>
)
export const IconCube = (p: P) => (
  <Svg {...p}>
    {/* the inside of the cube: two walls and the floor meeting at a corner */}
    <path d="M12 3.5 19.5 7.7v8.6L12 20.5l-7.5-4.2V7.7L12 3.5Z" />
    <path d="M12 12V3.5M12 12l-7.5 4.3M12 12l7.5 4.3" />
  </Svg>
)
