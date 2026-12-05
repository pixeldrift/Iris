import { addDays, diffDays, toISO } from './dates'
import { isDemoFolder, isDemoPerson, isDemoTask } from './seed'
import { isLate } from './tasks'
import type { Folder, FlowerShape, Person, Task } from './types'

// The Garden's achievements (see docs/ACHIEVEMENTS.md): the list, how each is earned, and how the score and level are worked out. Pure, so it is tested
// and can be ported. Nothing here touches the store: `observe` turns a change in the data into counters, and `evaluate` reads counters and data.

export type AchievementGroup = 'First steps' | 'Exploring' | 'Doing' | 'Rhythm'
export type Tier = 'Bronze' | 'Silver' | 'Gold'

/** What is remembered about how the app has been used (on this device), because it cannot be worked out from the tasks alone. */
export interface Counters {
  created: number
  finished: number
  listCreated: boolean
  entryTicked: boolean
  pictured: boolean
  groupMade: boolean
  tagged: boolean
  personAdded: boolean
  assigned: boolean
  reminderSet: boolean
  dated: boolean
  repeated: boolean
  nested: boolean
  matryoshka: boolean
  colourChanged: boolean
  shapeChanged: boolean
  quickPhrase: boolean
  reordered: boolean
  movedToGroup: boolean
  look3d: boolean
  resetLevel: boolean
  gamesPlayed: number
  popModes: string[]
  viewsOpened: string[]
  viewsWithTask: string[]
  /** The days the app was opened (the last 400), and how many times today. */
  days: string[]
  opens: { day: string; n: number }
  /** Tasks finished on each day (the last 400 days). Streaks, best day and best week come from this. */
  doneByDay: Record<string, number>
  /** The best of each, kept so that deleting things later never lowers them. */
  bestDay: number
  bestWeek: number
  longestStreak: number
  /** When progress first moved off 0 for a task (so a slow climb to 100% can be told). */
  progressStart: Record<string, string>
  slowSteady: boolean
  closer: boolean
  cleanSweep: boolean
  cleanSlate: boolean
  sharedGroup: boolean
  connected: boolean
  sharedWin: boolean
  /** Recent finish times (ms), for Flurry. */
  doneTimes: number[]
  // secrets
  moonlit: boolean
  earlyBird: boolean
  justInTime: boolean
  makeAWish: boolean
  happyBirthday: boolean
  flurry: boolean
  fineWine: boolean
  welcomeBack: boolean
  stillWater: boolean
  /** The day someone came back after a week away (finishing something that day is Welcome back), and when the profile's birthday was last changed. */
  returnDay: string | null
  birthdayWatch: { value: string; since: number } | null
  lastOpenDay: string | null
  /** Points from what was done (the achievements' own points are added on top). */
  points: number
  daily: { day: string; progress: number; ticks: number; visits: number }
  /** What was already there when achievements first came to this device has been counted (once). */
  backfilled: boolean
}

export const emptyCounters = (): Counters => ({
  created: 0,
  finished: 0,
  listCreated: false,
  entryTicked: false,
  pictured: false,
  groupMade: false,
  tagged: false,
  personAdded: false,
  assigned: false,
  reminderSet: false,
  dated: false,
  repeated: false,
  nested: false,
  matryoshka: false,
  colourChanged: false,
  shapeChanged: false,
  quickPhrase: false,
  reordered: false,
  movedToGroup: false,
  look3d: false,
  resetLevel: false,
  gamesPlayed: 0,
  popModes: [],
  viewsOpened: [],
  viewsWithTask: [],
  days: [],
  opens: { day: '', n: 0 },
  doneByDay: {},
  bestDay: 0,
  bestWeek: 0,
  longestStreak: 0,
  progressStart: {},
  slowSteady: false,
  closer: false,
  cleanSweep: false,
  cleanSlate: false,
  sharedGroup: false,
  connected: false,
  sharedWin: false,
  doneTimes: [],
  moonlit: false,
  earlyBird: false,
  justInTime: false,
  makeAWish: false,
  happyBirthday: false,
  flurry: false,
  fineWine: false,
  welcomeBack: false,
  stillWater: false,
  returnDay: null,
  birthdayWatch: null,
  lastOpenDay: null,
  points: 0,
  daily: { day: '', progress: 0, ticks: 0, visits: 0 },
  backfilled: false,
})

/** Fill in anything a saved copy from an older build does not have yet. */
export const withDefaults = (c: Partial<Counters> | undefined): Counters => ({ ...emptyCounters(), ...(c ?? {}) })

export interface Snapshot {
  /** The person's own things only: the sample data does not count. */
  tasks: Task[]
  folders: Folder[]
  people: Person[]
  counters: Counters
  /** The day today (ISO) and the moment now (ms). */
  today: string
  now: number
}

export interface Result {
  done: boolean
  progress?: [number, number]
}

export interface Achievement {
  id: string
  name: string
  /** The one-line quote on the card. */
  line: string
  /** How it is earned. */
  how: string
  group: AchievementGroup
  tier: Tier
  points: number
  /** A secret is not on the shelf until found, and its card says nothing until then. */
  secret?: boolean
  shape: FlowerShape
  hue: number
  check: (s: Snapshot) => Result
}

export const VIEW_IDS = ['pond', 'list', 'board', 'priority', 'gravity', 'calendar', 'timeline', 'overview', 'spatial']
const TASK_VIEWS = VIEW_IDS.filter((v) => v !== 'overview') // (the Garden itself has no tasks to open)

const yes = (done: boolean): Result => ({ done })
const upto = (n: number, of: number): Result => ({ done: n >= of, progress: [Math.min(n, of), of] })

/** Days in a row with at least one thing finished, ending today (or yesterday: today may still be open). */
export function streakNow(doneByDay: Record<string, number>, today: string): number {
  let day = (doneByDay[today] ?? 0) > 0 ? today : addDays(today, -1)
  let n = 0
  while ((doneByDay[day] ?? 0) > 0) {
    n++
    day = addDays(day, -1)
  }
  return n
}

/** The longest run of days anywhere in the record. */
export function longestStreak(doneByDay: Record<string, number>): number {
  const days = Object.keys(doneByDay).filter((d) => doneByDay[d] > 0).sort()
  let best = 0
  let run = 0
  let prev = ''
  for (const d of days) {
    run = prev && diffDays(prev, d) === 1 ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

/** The most finished on any one day, and in any seven days in a row. */
export function bestDayAndWeek(doneByDay: Record<string, number>): { day: { date: string; n: number } | null; week: { from: string; n: number } | null } {
  const days = Object.keys(doneByDay).filter((d) => doneByDay[d] > 0).sort()
  let day: { date: string; n: number } | null = null
  let week: { from: string; n: number } | null = null
  for (const d of days) {
    if (!day || doneByDay[d] > day.n) day = { date: d, n: doneByDay[d] }
    let sum = 0
    for (let i = 0; i < 7; i++) sum += doneByDay[addDays(d, i)] ?? 0
    if (!week || sum > week.n) week = { from: d, n: sum }
  }
  return { day, week }
}

const daysWithDone = (doneByDay: Record<string, number>, from: string, n: number) => Array.from({ length: n }, (_, i) => (doneByDay[addDays(from, i)] ?? 0) > 0).filter(Boolean).length

const planned = (tasks: Task[], day: string) => tasks.some((t) => !t.draft && (t.day === day || (!t.day && t.due === day)))

export const ACHIEVEMENTS: Achievement[] = [
  // ---- First steps
  { id: 'hello-pond', name: 'Hello, pond', line: 'Every garden begins with one seed.', how: 'Create your first task.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'blossom', hue: 330, check: (s) => yes(s.counters.created >= 1) },
  { id: 'tick', name: 'Tick!', line: 'That small, satisfying click.', how: 'Finish a task.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'daisy', hue: 150, check: (s) => yes(s.counters.finished >= 1) },
  { id: 'making-a-list', name: 'Making a list', line: 'Checking things off, one by one.', how: 'Create a list and tick an entry.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'tulip', hue: 200, check: (s) => yes(s.counters.listCreated && s.counters.entryTicked) },
  { id: 'say-cheese', name: 'Say cheese', line: 'A picture, kept for later.', how: 'Attach a picture to a task.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'poppy', hue: 15, check: (s) => yes(s.counters.pictured) },
  { id: 'tagged', name: 'Tagged', line: 'Everything in its place.', how: 'Make a group and put a task in it.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'iris', hue: 270, check: (s) => yes(s.counters.groupMade && s.counters.tagged) },
  { id: 'not-alone', name: 'Not alone', line: 'Better with company.', how: 'Add a person.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'cosmos', hue: 345, check: (s) => yes(s.counters.personAdded) },
  { id: 'teamwork', name: 'Teamwork', line: 'Many hands.', how: 'Give a task to someone.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'hibiscus', hue: 5, check: (s) => yes(s.counters.assigned) },
  { id: 'on-the-clock', name: 'On the clock', line: 'A nudge, right when it is needed.', how: 'Set a reminder.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'bell', hue: 190, check: (s) => yes(s.counters.reminderSet) },
  { id: 'dated', name: 'Dated', line: 'Pinned to the calendar.', how: 'Give a task a day or a deadline.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'sunflower', hue: 45, check: (s) => yes(s.counters.dated) },
  { id: 'round-and-round', name: 'Round and round', line: 'Some things come back, and that is fine.', how: 'Make a task repeat.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'pinwheel', hue: 215, check: (s) => yes(s.counters.repeated) },

  { id: 'jotted', name: 'Jotted down', line: 'Words, kept safe.', how: 'Write a note on a task.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'lily', hue: 175, check: (s) => yes(s.tasks.some((t) => t.notes.trim().length > 0)) },
  { id: 'it-matters', name: 'It matters', line: 'Some things come first.', how: 'Say how much a task matters.', group: 'First steps', tier: 'Bronze', points: 5, shape: 'rose', hue: 355, check: (s) => yes(s.tasks.some((t) => t.importance !== 0.5)) },

  // ---- Exploring
  { id: 'explorer', name: 'Explorer', line: 'You have seen every corner.', how: 'Open every view, and open a task from each.', group: 'Exploring', tier: 'Gold', points: 40, shape: 'cosmos', hue: 285, check: (s) => {
    const seen = VIEW_IDS.filter((v) => s.counters.viewsOpened.includes(v)).length + TASK_VIEWS.filter((v) => s.counters.viewsWithTask.includes(v)).length
    return upto(seen, VIEW_IDS.length + TASK_VIEWS.length)
  } },
  { id: 'say-it-your-way', name: 'Say it your way', line: 'It understood you.', how: 'Add a task by typing a phrase Lilac understands, like “dentist friday 2pm”.', group: 'Exploring', tier: 'Bronze', points: 5, shape: 'tulip', hue: 300, check: (s) => yes(s.counters.quickPhrase) },
  { id: 'all-around-you', name: 'All around you', line: 'Your tasks, hung in the air.', how: 'Look around in 3D and use Reset level.', group: 'Exploring', tier: 'Silver', points: 15, shape: 'pinwheel', hue: 215, check: (s) => ({ done: s.counters.look3d && s.counters.resetLevel, progress: [Number(s.counters.look3d) + Number(s.counters.resetLevel), 2] }) },
  { id: 'pop-it', name: 'Pop it', line: 'Squeak. Satisfying.', how: 'Play a round of the pop game.', group: 'Exploring', tier: 'Bronze', points: 5, shape: 'bell', hue: 190, check: (s) => yes(s.counters.gamesPlayed >= 1) },
  { id: 'triple-play', name: 'Triple play', line: 'Fun, game and delete: all three.', how: 'Play the pop game in all three modes.', group: 'Exploring', tier: 'Silver', points: 15, shape: 'daisy', hue: 165, check: (s) => upto(['fun', 'game', 'delete'].filter((m) => s.counters.popModes.includes(m)).length, 3) },
  { id: 'make-it-yours', name: 'Make it yours', line: 'Your colours, your flowers.', how: 'Change a group’s colour and pick a flower shape.', group: 'Exploring', tier: 'Bronze', points: 5, shape: 'rose', hue: 340, check: (s) => ({ done: s.counters.colourChanged && s.counters.shapeChanged, progress: [Number(s.counters.colourChanged) + Number(s.counters.shapeChanged), 2] }) },
  { id: 'bouquet', name: 'Bouquet', line: 'A little of everything.', how: 'Use six different flower shapes in your groups.', group: 'Exploring', tier: 'Silver', points: 15, shape: 'lily', hue: 160, check: (s) => upto(new Set(s.folders.map((f) => f.shape)).size, 6) },
  { id: 'rainbow', name: 'Rainbow', line: 'Every colour is here.', how: 'Have groups in six different colours.', group: 'Exploring', tier: 'Silver', points: 15, shape: 'sunflower', hue: 25, check: (s) => upto(new Set(s.folders.map((f) => Math.round(f.hue / 30) % 12)).size, 6) },
  { id: 'share-and-share-alike', name: 'Share and share alike', line: 'A garden for two.', how: 'Share a group.', group: 'Exploring', tier: 'Silver', points: 15, shape: 'blossom', hue: 320, check: (s) => yes(s.counters.sharedGroup) },
  { id: 'connected', name: 'Connected', line: 'Found each other.', how: 'Connect with someone who uses Lilac.', group: 'Exploring', tier: 'Silver', points: 15, shape: 'iris', hue: 255, check: (s) => yes(s.counters.connected) },

  { id: 'sized-up', name: 'Sized up', line: 'A deck is not a doorstep.', how: 'Say how big a task is.', group: 'Exploring', tier: 'Bronze', points: 5, shape: 'tulip', hue: 100, check: (s) => yes(s.tasks.some((t) => !!t.size)) },
  { id: 'branching-out', name: 'Branching out', line: 'Groups inside groups.', how: 'Put one group inside another.', group: 'Exploring', tier: 'Bronze', points: 5, shape: 'hibiscus', hue: 130, check: (s) => yes(s.folders.some((f) => !!f.parentId)) },

  // ---- Doing
  { id: 'habit-forming', name: 'Habit forming', line: 'It is starting to stick.', how: 'Keep a repeating task going for two weeks.', group: 'Doing', tier: 'Silver', points: 20, shape: 'hibiscus', hue: 350, check: (s) => yes(s.tasks.some((t) => t.log.length >= 3 && diffDays([...t.log].sort()[0], s.today) >= 14 && t.log.some((d) => diffDays(d, s.today) <= 7))) },
  { id: 'clean-sweep', name: 'Clean sweep', line: 'Nothing overdue. Breathe.', how: 'Clear every overdue item.', group: 'Doing', tier: 'Silver', points: 20, shape: 'lily', hue: 160, check: (s) => yes(s.counters.cleanSweep) },
  { id: 'clean-slate', name: 'Clean slate', line: 'A whole day, done.', how: 'Finish every task planned for a day (at least 3).', group: 'Doing', tier: 'Silver', points: 20, shape: 'daisy', hue: 60, check: (s) => yes(s.counters.cleanSlate) },
  { id: 'big-day', name: 'Big day', line: 'Look at you go.', how: 'Finish 5 things in a day.', group: 'Doing', tier: 'Silver', points: 15, shape: 'rose', hue: 340, check: (s) => upto(s.counters.bestDay, 5) },
  { id: 'closer', name: 'Closer', line: 'It waited, and you came back.', how: 'Finish something that has waited more than 30 days.', group: 'Doing', tier: 'Silver', points: 15, shape: 'poppy', hue: 25, check: (s) => yes(s.counters.closer) },
  { id: 'slow-and-steady', name: 'Slow and steady', line: 'A little every day adds up.', how: 'Take one task from 0% to 100% over at least three days.', group: 'Doing', tier: 'Silver', points: 15, shape: 'bell', hue: 180, check: (s) => yes(s.counters.slowSteady) },
  { id: 'shared-win', name: 'Shared win', line: 'You were counted on.', how: 'Finish a task someone gave you.', group: 'Doing', tier: 'Silver', points: 15, shape: 'blossom', hue: 310, check: (s) => yes(s.counters.sharedWin) },
  { id: 'nesting', name: 'Nesting', line: 'A list inside a list.', how: 'Put a checklist entry inside another.', group: 'Doing', tier: 'Bronze', points: 5, shape: 'bell', hue: 250, check: (s) => yes(s.counters.nested) },
  { id: 'move-it', name: 'Move it', line: 'Right where it belongs.', how: 'Drag a task into a group.', group: 'Doing', tier: 'Bronze', points: 5, shape: 'iris', hue: 275, check: (s) => yes(s.counters.movedToGroup) },
  { id: 'in-my-order', name: 'In my order', line: 'Your list, your way.', how: 'Reorder a list by hand.', group: 'Doing', tier: 'Bronze', points: 5, shape: 'tulip', hue: 205, check: (s) => yes(s.counters.reordered) },
  { id: 'hat-trick', name: 'Hat trick', line: 'Three in one day.', how: 'Finish 3 things in a day.', group: 'Doing', tier: 'Bronze', points: 5, shape: 'pinwheel', hue: 20, check: (s) => upto(s.counters.bestDay, 3) },
  { id: 'every-last-one', name: 'Every last one', line: 'The whole list, ticked.', how: 'Tick every entry of a checklist with at least 3.', group: 'Doing', tier: 'Bronze', points: 5, shape: 'daisy', hue: 85, check: (s) => yes(s.tasks.some((t) => t.items.length >= 3 && t.items.every((i) => i.done))) },

  // ---- Rhythm
  { id: 'three-in-a-row', name: 'Three in a row', line: 'A good start.', how: 'Finish something 3 days running.', group: 'Rhythm', tier: 'Bronze', points: 5, shape: 'daisy', hue: 70, check: (s) => upto(s.counters.longestStreak, 3) },
  { id: 'seven-in-a-row', name: 'Seven in a row', line: 'A whole week of blooming.', how: 'Finish something 7 days running.', group: 'Rhythm', tier: 'Silver', points: 25, shape: 'sunflower', hue: 45, check: (s) => upto(s.counters.longestStreak, 7) },
  { id: 'fortnight', name: 'Fortnight', line: 'Two weeks and counting.', how: 'Finish something 14 days running.', group: 'Rhythm', tier: 'Silver', points: 40, shape: 'daisy', hue: 55, check: (s) => upto(s.counters.longestStreak, 14) },
  { id: 'a-month-of-days', name: 'A month of days', line: 'You keep coming back.', how: 'Finish something 30 days running.', group: 'Rhythm', tier: 'Gold', points: 100, shape: 'hibiscus', hue: 350, check: (s) => upto(s.counters.longestStreak, 30) },
  { id: 'a-hundred-days', name: 'A hundred days', line: 'A habit, well and truly.', how: 'Finish something 100 days running.', group: 'Rhythm', tier: 'Gold', points: 250, shape: 'rose', hue: 330, check: (s) => upto(s.counters.longestStreak, 100) },
  { id: 'back-again', name: 'Back again', line: 'Three visits, one day.', how: 'Open the app 3 times in a day.', group: 'Rhythm', tier: 'Bronze', points: 5, shape: 'blossom', hue: 300, check: (s) => upto(s.counters.opens.day === s.today ? s.counters.opens.n : 0, 3) },
  { id: 'steady-week', name: 'Steady week', line: 'Most days, a little something.', how: 'Finish something on at least 5 days of a 7-day stretch (any days).', group: 'Rhythm', tier: 'Silver', points: 25, shape: 'cosmos', hue: 230, check: (s) => {
    let best = 0
    for (const d of Object.keys(s.counters.doneByDay)) best = Math.max(best, daysWithDone(s.counters.doneByDay, d, 7))
    return upto(best, 5)
  } },
  { id: 'planned-ahead', name: 'Planned ahead', line: 'The week is already in order.', how: 'Have something planned for each of the next 7 days.', group: 'Rhythm', tier: 'Silver', points: 20, shape: 'lily', hue: 170, check: (s) => upto(Array.from({ length: 7 }, (_, i) => planned(s.tasks, addDays(s.today, i))).filter(Boolean).length, 7) },
  { id: 'ten-down', name: 'Ten down', line: 'Ten things, finished.', how: 'Finish 10 things.', group: 'Rhythm', tier: 'Bronze', points: 5, shape: 'daisy', hue: 140, check: (s) => upto(s.counters.finished, 10) },
  { id: 'twenty-five', name: 'Twenty-five', line: 'A handful of handfuls.', how: 'Finish 25 things.', group: 'Rhythm', tier: 'Bronze', points: 10, shape: 'cosmos', hue: 105, check: (s) => upto(s.counters.finished, 25) },
  { id: 'one-hundred', name: 'One hundred', line: 'A meadow of finished things.', how: 'Finish 100 things.', group: 'Rhythm', tier: 'Silver', points: 40, shape: 'sunflower', hue: 40, check: (s) => upto(s.counters.finished, 100) },
  { id: 'a-thousand', name: 'A thousand', line: 'A whole field.', how: 'Finish 1,000 things.', group: 'Rhythm', tier: 'Gold', points: 250, shape: 'sunflower', hue: 30, check: (s) => upto(s.counters.finished, 1000) },

  // ---- Secrets (none of these appear anywhere until found)
  { id: 'moonlit', name: 'Night owl', line: 'Burning the midnight oil.', how: 'Finished something between midnight and 4 am.', group: 'Rhythm', tier: 'Silver', points: 10, secret: true, shape: 'iris', hue: 250, check: (s) => yes(s.counters.moonlit) },
  { id: 'early-bird', name: 'Early bird', line: 'Catching those worms.', how: 'Finished something between 4 and 6 am.', group: 'Rhythm', tier: 'Silver', points: 10, secret: true, shape: 'daisy', hue: 55, check: (s) => yes(s.counters.earlyBird) },
  { id: 'just-in-time', name: 'Just in time', line: 'Cutting it close! Let’s not make that a habit!', how: 'Finished a task in the last hour before its deadline.', group: 'Doing', tier: 'Silver', points: 10, secret: true, shape: 'poppy', hue: 15, check: (s) => yes(s.counters.justInTime) },
  { id: 'make-a-wish', name: 'Make a wish', line: 'Eleven eleven.', how: 'Did something at 11:11.', group: 'Rhythm', tier: 'Silver', points: 10, secret: true, shape: 'cosmos', hue: 290, check: (s) => yes(s.counters.makeAWish) },
  { id: 'happy-birthday', name: 'Happy birthday', line: 'Many happy returns.', how: 'Used the app on your birthday.', group: 'Rhythm', tier: 'Silver', points: 10, secret: true, shape: 'rose', hue: 340, check: (s) => yes(s.counters.happyBirthday) },
  { id: 'flurry', name: 'Flurry', line: 'Ten in an hour.', how: 'Finished 10 things within an hour.', group: 'Doing', tier: 'Silver', points: 10, secret: true, shape: 'pinwheel', hue: 200, check: (s) => yes(s.counters.flurry) },
  { id: 'fine-wine', name: 'Fine wine', line: 'Some things are worth the wait.', how: 'Finished something that had waited more than a year.', group: 'Doing', tier: 'Gold', points: 10, secret: true, shape: 'hibiscus', hue: 345, check: (s) => yes(s.counters.fineWine) },
  { id: 'welcome-back', name: 'Welcome back', line: 'We kept your seat warm.', how: 'Came back after a week away and finished something that day.', group: 'Rhythm', tier: 'Silver', points: 10, secret: true, shape: 'blossom', hue: 310, check: (s) => yes(s.counters.welcomeBack) },
  { id: 'matryoshka', name: 'Matryoshka', line: 'Doll inside a doll inside a doll.', how: 'Nested a checklist entry, or a group, three levels deep.', group: 'Doing', tier: 'Silver', points: 10, secret: true, shape: 'bell', hue: 260, check: (s) => yes(s.counters.matryoshka) },
  { id: 'still-water', name: 'Still water', line: 'You just sat and watched.', how: 'Left the Pond open and untouched for five minutes.', group: 'Exploring', tier: 'Silver', points: 10, secret: true, shape: 'lily', hue: 195, check: (s) => yes(s.counters.stillWater) },
]

export const ACHIEVEMENT_BY_ID = new Map(ACHIEVEMENTS.map((t) => [t.id, t]))
export const ordinary = ACHIEVEMENTS.filter((t) => !t.secret)
export const secrets = ACHIEVEMENTS.filter((t) => t.secret)

/** Where each achievement stands now. */
export function evaluate(s: Snapshot): Map<string, Result> {
  return new Map(ACHIEVEMENTS.map((t) => [t.id, t.check(s)]))
}

// ------------------------------------------------------------------------------------------------ levels

/** The points at which each level starts: Level 1 at 0, then 100, 250, 500, 850, 1,300, and about 1.5x further apart each time after. */
export const LEVEL_STARTS = [0, 100, 250, 500, 850, 1300, 1950, 2900, 4300, 6400, 9500]
export function levelFor(points: number): { level: number; at: number; next: number; into: number } {
  let level = 1
  while (level < LEVEL_STARTS.length && points >= LEVEL_STARTS[level]) level++
  const at = LEVEL_STARTS[level - 1]
  const next = LEVEL_STARTS[level] ?? Math.round(at * 1.5)
  return { level, at, next, into: points - at }
}

// ------------------------------------------------------------------------------------------------ noticing what happens

export interface Watched {
  tasks: Task[]
  folders: Folder[]
  people: Person[]
  /** Where the pop game's rounds stand (the store counts them). */
  popGames: number
  /** The person's own account id, to know which assigned tasks are theirs. */
  me?: string
}

const own = <T extends { id: string }>(list: T[], demo: (id: string) => boolean) => list.filter((x) => !demo(x.id))

/** Keep only the person's own things (never the sample data). */
export function ownOnly(w: Watched): Watched {
  return { ...w, tasks: own(w.tasks, isDemoTask), folders: own(w.folders, isDemoFolder), people: own(w.people, isDemoPerson) }
}

const hourOf = (ms: number) => new Date(ms).getHours()
const dayKey = (ms: number) => toISO(new Date(ms))

const trim = <T>(list: T[], n: number) => (list.length > n ? list.slice(list.length - n) : list)
function trimDays(m: Record<string, number>, keep = 400): Record<string, number> {
  const keys = Object.keys(m).sort()
  if (keys.length <= keep) return m
  return Object.fromEntries(keys.slice(keys.length - keep).map((k) => [k, m[k]]))
}

const deadlineOf = (t: Task): number | null => {
  if (!t.due) return null
  const [y, m, d] = t.due.split('-').map(Number)
  const [hh, mm] = (t.dueTime ?? '23:59').split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm, t.dueTime ? 0 : 59).getTime()
}

const depthOfFolder = (folders: Folder[], id: string): number => {
  let n = 0
  let cur = folders.find((f) => f.id === id)
  while (cur?.parentId && n < 20) {
    n++
    cur = folders.find((f) => f.id === cur!.parentId)
  }
  return n
}

/**
 * What changed between two moments, as counters: things made and finished, first times, the day's tally, secrets that happen in the moment.
 * `now` is when it happened. Pure: the caller keeps the result.
 */
export function observe(prevAll: Watched, nextAll: Watched, c0: Counters, now: number): Counters {
  const prev = ownOnly(prevAll)
  const next = ownOnly(nextAll)
  const c: Counters = { ...c0, popModes: [...c0.popModes], viewsOpened: [...c0.viewsOpened], viewsWithTask: [...c0.viewsWithTask], doneByDay: { ...c0.doneByDay }, progressStart: { ...c0.progressStart }, doneTimes: [...c0.doneTimes], daily: { ...c0.daily } }
  const day = dayKey(now)
  if (c.daily.day !== day) c.daily = { day, progress: 0, ticks: 0, visits: c.daily.day === day ? c.daily.visits : 0 }
  const prevTask = new Map(prevAll.tasks.map((t) => [t.id, t]))
  let touched = false

  // made things
  const before = new Set(prev.tasks.filter((t) => !t.draft).map((t) => t.id))
  for (const t of next.tasks) {
    if (t.draft || before.has(t.id)) continue
    c.created++
    touched = true
    if (t.kind === 'list') c.listCreated = true
  }
  // changes to things that were already there (and the sample data too, for the things anyone might try on it)
  for (const t of nextAll.tasks) {
    const p = prevTask.get(t.id)
    if (!p || t.draft) continue
    if (JSON.stringify(p) !== JSON.stringify(t)) touched = true
    if (t.kind === 'list' && p.kind !== 'list') c.listCreated = true
    const tickedBefore = p.items.filter((i) => i.done).length
    const ticked = t.items.filter((i) => i.done).length
    if (ticked > tickedBefore) {
      c.entryTicked = true
      if (c.daily.ticks < 10) {
        c.daily.ticks++
        c.points += 1
      }
    }
    if (t.items.some((i) => (i.depth ?? 0) >= 1)) c.nested = true
    if (t.items.some((i) => (i.depth ?? 0) >= 2)) c.matryoshka = true
    if ((t.images?.length ?? 0) + (t.image ? 1 : 0) > (p.images?.length ?? 0) + (p.image ? 1 : 0)) c.pictured = true
    if (t.folderIds.length > p.folderIds.length) c.tagged = true
    if ((t.assigneeIds?.length ?? 0) > (p.assigneeIds?.length ?? 0) || (t.assigneeId && !p.assigneeId)) c.assigned = true
    if ((p.remindAt == null && t.remindAt != null) || ((p.alerts?.length ?? 0) === 0 && (t.alerts?.length ?? 0) > 0) || (p.dueRemindAt == null && t.dueRemindAt != null)) c.reminderSet = true
    if ((!p.day && t.day) || (!p.due && t.due)) c.dated = true
    if (!p.repeat && t.repeat) c.repeated = true
    // progress
    const was = p.progress ?? 0
    const is = t.progress ?? 0
    if (was === 0 && is > 0 && !c.progressStart[t.id]) c.progressStart[t.id] = day
    if (is > was && c.daily.progress < 10) {
      const gain = Math.min(2, is - was > 25 ? 2 : 1)
      c.daily.progress += gain
      c.points += gain
    }
  }
  // finished: a task newly done, or one more occurrence of a repeating task
  const finishedNow: Task[] = []
  for (const t of nextAll.tasks) {
    const p = prevTask.get(t.id)
    if (!p || t.draft) continue
    if (p.status !== 'done' && t.status === 'done') finishedNow.push(t)
    else if (t.log.length > p.log.length) finishedNow.push(t)
    else if (p.status === 'done' && t.status !== 'done' && t.completedAt == null && c.doneByDay[day]) {
      // unticked: it does not count after all (the same day only)
      c.doneByDay[day] = Math.max(0, c.doneByDay[day] - 1)
      c.finished = Math.max(0, c.finished - 1)
    }
  }
  for (const t of finishedNow) {
    c.finished++
    c.doneByDay[day] = (c.doneByDay[day] ?? 0) + 1
    c.points += 5 + (t.importance >= 0.7 ? 2 : 0)
    c.doneTimes.push(now)
    const h = hourOf(now)
    if (h < 4) c.moonlit = true
    if (h >= 4 && h < 6) c.earlyBird = true
    const deadline = deadlineOf(t)
    if (deadline !== null && deadline >= now && deadline - now <= 3_600_000) c.justInTime = true
    if (now - t.createdAt > 30 * 86_400_000) c.closer = true
    if (now - t.createdAt > 365 * 86_400_000) c.fineWine = true
    if (c.returnDay === day) c.welcomeBack = true
    if (t.workspaceId && t.assigneeIds?.some((a) => nextAll.me && a === nextAll.me)) c.sharedWin = true
    const start = c.progressStart[t.id]
    if (start && diffDays(start, day) >= 3 && (t.progress ?? 0) >= 100) c.slowSteady = true
    // every task planned for that day is done (at least three)
    const planDay = t.day
    if (planDay) {
      const that = next.tasks.filter((x) => x.day === planDay && !x.draft)
      if (that.length >= 3 && that.every((x) => x.status === 'done')) c.cleanSlate = true
    }
  }
  if (finishedNow.length) touched = true
  c.doneTimes = trim(c.doneTimes.filter((m) => now - m < 3_600_000), 40)
  if (c.doneTimes.length >= 10) c.flurry = true
  c.doneByDay = trimDays(c.doneByDay)

  // the overdue list emptied
  const lateBefore = prev.tasks.filter(isLate).length
  const lateNow = next.tasks.filter(isLate).length
  if (lateBefore > 0 && lateNow === 0) {
    c.cleanSweep = true
    c.points += 10
  }

  // groups and people
  const knownFolders = new Map(prev.folders.map((f) => [f.id, f]))
  for (const f of next.folders) {
    const p = knownFolders.get(f.id)
    if (!p) {
      c.groupMade = true
      touched = true
    } else {
      if (p.hue !== f.hue) c.colourChanged = true
      if (p.shape !== f.shape) c.shapeChanged = true
    }
    if (depthOfFolder(next.folders, f.id) >= 2) c.matryoshka = true
    if (f.workspaceId) c.sharedGroup = true
  }
  if (next.people.length > prev.people.length) {
    c.personAdded = true
    touched = true
  }
  if (next.people.some((p) => p.link)) c.connected = true
  if (nextAll.popGames > prevAll.popGames) c.gamesPlayed += nextAll.popGames - prevAll.popGames

  // 11:11, am or pm: anything done to a task
  if (touched) {
    const d = new Date(now)
    if (d.getMinutes() === 11 && (d.getHours() === 11 || d.getHours() === 23)) c.makeAWish = true
  }
  // the birthday in the profile counts only if it was already there a fortnight ago
  const me = nextAll.people.find((p) => p.isMe)
  c.birthdayWatch = noteBirthday(c.birthdayWatch, me?.birthday ?? null, now)
  if (birthdayToday(c.birthdayWatch, now)) c.happyBirthday = true
  return c
}

/**
 * Count what someone had already done before achievements existed, from the things they have now (the sample data never counts).
 * Only what the data really shows: nothing is guessed, and what was already counted is never lowered. Null when there is nothing of theirs yet,
 * so that it is tried again once their things have arrived (e.g. from the account).
 */
export function backfill(wAll: Watched, c0: Counters): Counters | null {
  const w = ownOnly(wAll)
  const tasks = w.tasks.filter((t) => !t.draft)
  if (!tasks.length && !w.folders.length) return null
  const c: Counters = { ...c0, doneByDay: { ...c0.doneByDay }, days: [...c0.days] }
  const done = tasks.filter((t) => t.status === 'done')
  const logged = tasks.reduce((n, t) => n + t.log.length, 0)
  c.created = Math.max(c.created, tasks.length)
  c.finished = Math.max(c.finished, done.length + logged)
  const perDay: Record<string, number> = {}
  for (const t of done) if (t.completedAt) perDay[dayKey(t.completedAt)] = (perDay[dayKey(t.completedAt)] ?? 0) + 1
  for (const t of tasks) for (const d of t.log) perDay[d] = (perDay[d] ?? 0) + 1
  for (const [d, n] of Object.entries(perDay)) c.doneByDay[d] = Math.max(c.doneByDay[d] ?? 0, n)
  c.doneByDay = trimDays(c.doneByDay)
  for (const d of Object.keys(perDay)) if (!c.days.includes(d)) c.days.push(d)
  c.days = trim(c.days.sort(), 400)
  const any = (f: (t: Task) => boolean) => tasks.some(f)
  c.listCreated ||= any((t) => t.kind === 'list')
  c.entryTicked ||= any((t) => t.items.some((i) => i.done))
  c.pictured ||= any((t) => (t.images?.length ?? 0) + (t.image ? 1 : 0) > 0)
  c.groupMade ||= w.folders.length > 0
  c.tagged ||= any((t) => t.folderIds.some((id) => w.folders.some((f) => f.id === id)))
  c.personAdded ||= w.people.some((p) => !p.isMe)
  c.assigned ||= any((t) => (t.assigneeIds?.length ?? 0) > 0 || !!t.assigneeId)
  c.reminderSet ||= any((t) => t.remindAt != null || (t.alerts?.length ?? 0) > 0 || t.dueRemindAt != null)
  c.dated ||= any((t) => !!t.day || !!t.due)
  c.repeated ||= any((t) => !!t.repeat)
  c.nested ||= any((t) => t.items.some((i) => (i.depth ?? 0) >= 1))
  c.matryoshka ||= any((t) => t.items.some((i) => (i.depth ?? 0) >= 2)) || w.folders.some((f) => depthOfFolder(w.folders, f.id) >= 2)
  c.sharedGroup ||= w.folders.some((f) => !!f.workspaceId)
  c.connected ||= w.people.some((p) => !!p.link)
  c.sharedWin ||= done.some((t) => !!t.workspaceId && !!wAll.me && !!t.assigneeIds?.includes(wAll.me))
  c.gamesPlayed = Math.max(c.gamesPlayed, wAll.popGames)
  for (const t of done) {
    if (!t.completedAt) continue
    const h = hourOf(t.completedAt)
    if (h < 4) c.moonlit = true
    else if (h < 6) c.earlyBird = true
    const deadline = deadlineOf(t)
    if (deadline !== null && deadline >= t.completedAt && deadline - t.completedAt <= 3_600_000) c.justInTime = true
    if (t.completedAt - t.createdAt > 30 * 86_400_000) c.closer = true
    if (t.completedAt - t.createdAt > 365 * 86_400_000) c.fineWine = true
  }
  // a day when every task planned for it (at least three) got done
  const byPlan = new Map<string, Task[]>()
  for (const t of tasks) if (t.day) byPlan.set(t.day, [...(byPlan.get(t.day) ?? []), t])
  for (const list of byPlan.values()) if (list.length >= 3 && list.every((t) => t.status === 'done')) c.cleanSlate = true
  // what finishing them was worth, so the level is not back at 1
  c.points = Math.max(c.points, (done.length + logged) * 5)
  c.backfilled = true
  return c
}

/** Keep track of when the profile's birthday last changed. */
export function noteBirthday(watch: Counters['birthdayWatch'], value: string | null, now: number): Counters['birthdayWatch'] {
  if (!value) return null
  return watch && watch.value === value ? watch : { value, since: now }
}

/** It is that day, and the birthday has been in the profile for at least 14 days. */
export function birthdayToday(watch: Counters['birthdayWatch'], now: number): boolean {
  if (!watch || now - watch.since < 14 * 86_400_000) return false
  const b = watch.value.startsWith('--') ? watch.value.slice(2) : watch.value.slice(5)
  const d = new Date(now)
  return b === `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The app was opened (or came back into view after a while). */
export function noteOpen(c0: Counters, now: number): Counters {
  const day = dayKey(now)
  const c: Counters = { ...c0, days: [...c0.days], daily: { ...c0.daily } }
  if (c.opens.day !== day) c.opens = { day, n: 0 }
  c.opens = { day, n: c.opens.n + 1 }
  if (!c.days.includes(day)) c.days = trim([...c.days, day], 400)
  if (c.daily.day !== day) c.daily = { day, progress: 0, ticks: 0, visits: 0 }
  if (c.opens.n > 1 && c.daily.visits < 3) {
    c.daily.visits++
    c.points += 1
  }
  if (c.lastOpenDay && c.lastOpenDay !== day && diffDays(c.lastOpenDay, day) >= 7) c.returnDay = day
  c.lastOpenDay = day
  if (birthdayToday(c.birthdayWatch, now)) c.happyBirthday = true
  return c
}

/** Everything an achievement check reads: the personal bests are folded in so they only ever go up. */
export function withBests(c: Counters, today: string): Counters {
  const { day, week } = bestDayAndWeek(c.doneByDay)
  return { ...c, bestDay: Math.max(c.bestDay, day?.n ?? 0), bestWeek: Math.max(c.bestWeek, week?.n ?? 0), longestStreak: Math.max(c.longestStreak, longestStreak(c.doneByDay), streakNow(c.doneByDay, today)) }
}

export const totalPoints = (c: Counters, earned: Record<string, number>): number => c.points + Object.keys(earned).reduce((n, id) => n + (ACHIEVEMENT_BY_ID.get(id)?.points ?? 0), 0)
