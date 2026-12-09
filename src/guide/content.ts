// What the tour says and which tips come up, with the rules for when a tip is due. Plain data and small pure functions, so it is tested.

export interface TourContext {
  /** A group is being looked at (the tour put it there to show the filter). */
  filtered: boolean
}

export interface TourStep {
  id: string
  title: string
  body: (c: TourContext) => string
  /** What to point at (a selector); none puts the card in the middle. */
  target?: string
  /** The menu is the thing pointed at, so on a phone it has to be open (and shut for the rest). */
  menu?: boolean
}

export const TOUR: TourStep[] = [
  {
    id: 'hello',
    title: 'A quick look around',
    body: () => 'Lilac does a lot, but only a few ideas matter. This takes about a minute, and you can skip it any time.',
  },
  {
    id: 'views',
    title: 'Views change how you look',
    body: () => 'The Pond, a list, a board, a calendar and more all show the same tasks in a different way. Switching views never changes your tasks.',
    target: '[data-section-id="views"]',
    menu: true,
  },
  {
    id: 'groups',
    title: 'Groups and people are filters',
    body: () => 'Tap a group or a person and every view shows only the tasks with it. Think of them as tags that narrow things down. Tap it again to let everything back in.',
    target: '[data-section-id="folders"]',
    menu: true,
  },
  {
    id: 'week',
    title: 'Days are filters too',
    body: () => 'The days of the week work the same way: tap one to see only what is on that day. Drag a task onto a day to give it that date, and it shows up on the calendar.',
    target: '[data-section-id="week"]',
    menu: true,
  },
  {
    id: 'breadcrumb',
    title: 'This line shows your filter',
    body: (c) => (c.filtered ? 'You are looking at one group right now. Tap any part of this line to step back out, or Everything to clear it.' : 'Pick a group and it shows up here. Tap any part of the line to step back out, or Everything to clear it.'),
    target: '[data-tour="filter"]',
  },
  {
    id: 'drag',
    title: 'Drag instead of opening',
    body: () => 'Drag a task onto a group, a person or a day here to file it, without opening it and changing its options. Lists, boards and the Pond take drops too: reorder, move, set priority.',
    target: '[data-section-id="folders"]',
    menu: true,
  },
  {
    id: 'people',
    title: 'People are tags too',
    body: () => 'Putting @someone on a task only labels it, like any tag. Nothing is shared and they are never told. A task named “break up with Joshua” stays private.',
    target: '[data-section-id="people"]',
    menu: true,
  },
  {
    id: 'sharing',
    title: 'Sharing is its own step',
    body: () => 'To share, use Share on a group. To hand a task to someone, use Assign inside it. You always choose these on purpose. One thing to know: a task you put in a shared group is seen by that group’s members, after a few seconds when you can still undo it.',
  },
]

export interface Tip {
  id: string
  text: string
}

/** Smaller things worth knowing, in the order they come up (one a day, once the tour has been seen). */
export const TIPS: Tip[] = [
  { id: 'swipe', text: 'On a phone, swipe a task sideways: left deletes it, right checks it off (or un-checks it).' },
  { id: 'tag-drag', text: 'Drag a group or person from a task’s tag box onto another task to give that one the same tag.' },
  { id: 'phrase', text: 'Type a task the way you would say it, like “dentist friday 2pm”, and Lilac fills in the day and time.' },
  { id: 'hold', text: 'Press and hold a task, then drag it onto a group in the sidebar. On a phone, drag it to the left edge and the menu opens under it.' },
  { id: 'priority', text: 'In the list sorted by priority, drag a task up or down: its importance changes to fit where you drop it.' },
  { id: 'keys', text: 'Press N anywhere to add a task, and / to search.' },
  { id: 'nest', text: 'Drag a group onto another group in the sidebar to put it inside, or onto the + to make it top-level.' },
  { id: 'colour', text: 'A task wears the colour of the first group you gave it. A group’s colour and flower are changed from its options in the sidebar.' },
  { id: 'sections', text: 'Drag a sidebar section by its grip to move it, or fold it with the arrow. Settings can hide the views you never use.' },
  { id: 'heart', text: 'Heart people in the address book to keep them in the sidebar, where you can filter by them or drop tasks on them.' },
  { id: 'undo', text: 'Did something by mistake? Undo is in the message that pops up, or press Ctrl or Cmd + Z.' },
  { id: 'slide', text: 'The thin bar on a task is a slider: press right on it (on a phone, rest your finger until the bar swells) and drag along it to set how far along it is, with no need to open the task. Dragging anywhere else moves the task as usual.' },
  { id: 'tally', text: 'On a task that counts items, tap the round + to add one, without opening it. Add a count under Progress in the task.' },
  { id: 'garden', text: 'The Garden keeps your achievements. Some are secrets, and you will know when you stumble on one.' },
]

/** The next tip not shown yet, or null when they have all been seen. */
export const nextTip = (seen: string[]): Tip | null => TIPS.find((t) => !seen.includes(t.id)) ?? null

/** A tip is due when tips are on, the tour has been seen, none was shown today, and some are left. */
export const tipDue = (g: { tipsOn: boolean; tourDone: boolean; seen: string[]; lastTip: string }, day: string): boolean => g.tipsOn && g.tourDone && g.lastTip !== day && nextTip(g.seen) !== null
