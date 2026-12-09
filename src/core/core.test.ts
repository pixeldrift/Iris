import { afterEach, describe, expect, it, vi } from 'vitest'
import { addDays, dayHint, dayLabel, diffDays, fromISO, MONTHS, monthGrid, ordinalSuffix, setWeekBegins, startOfWeek, today, WEEKDAYS, weekdayOrder } from './dates'
import { fuzzyRank, fuzzyScore, sameName } from './fuzzy'
import { oftenUsed, usageBonus, usageOf } from './usage'
import { canReparent, descendantIds, pathLabel, placeInTree } from './folders'
import { setDayEnds, graceToday } from './dayend'
import { normalizeTask, withoutHabit } from './normalize'
import { groupLook, MAX_DOTS } from './looks'
import { groupOfKey, instancesOf, realId } from './instances'
import { completedDateMatches, filterTasks, isLate, isOverdue, priorityDrop, scopeMatcher, formatTime, habitStreak, sortTasks, urgencyForDue, weightOf } from './tasks'
import { seedData } from './seed'
import type { Task } from './types'
import { alertLabel, dueAlerts, dueReminders, eventStart, eventStartsFor, formatReminder, hasPendingReminder, reminderPresets } from './reminders'
import { describeRecurrence, nextOccurrence, occursOn } from './recurrence'
import { parseQuickAdd } from './quickadd'
import { matchesQuery } from './search'
import { parseBirthday } from './birthday'
import { composeAddress, parseAddress, splitName, wantsLetters } from './people'

describe('dates', () => {
  it('adds and diffs days across month boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(diffDays('2026-02-27', '2026-03-02')).toBe(3)
  })
  it('labels the next days', () => {
    expect(dayLabel('2026-10-26', '2026-10-26')).toBe('Today')
    expect(dayLabel('2026-10-27', '2026-10-26')).toBe('Tomorrow')
    expect(dayLabel('2026-10-29', '2026-10-26')).toBe('Thursday')
  })
  it('builds a 42-cell month grid starting on Sunday', () => {
    const g = monthGrid(2026, 9)
    expect(g).toHaveLength(42)
    expect(g[0]).toBe(startOfWeek('2026-10-01'))
  })
})

describe('fuzzy', () => {
  const names = ['English 101', 'Biology', 'Garden', 'Thursday']
  it('matches prefixes, subsequences and typos', () => {
    expect(fuzzyRank('eng', names, (n) => n)[0]).toBe('English 101')
    expect(fuzzyRank('engilsh', names, (n) => n)[0]).toBe('English 101')
    expect(fuzzyRank('bilogy', names, (n) => n)[0]).toBe('Biology')
    expect(fuzzyRank('gdn', names, (n) => n)[0]).toBe('Garden')
  })
  it('matches the start of any word from the first letter, the middle of a word only from three letters, in that order of preference', () => {
    const groups = ['Trip to Japan', 'Japanese class', 'Project plan', 'Garden']
    expect(fuzzyRank('j', groups, (n) => n)).toEqual(['Japanese class', 'Trip to Japan']) // (the start of the name first, then the start of a later word)
    expect(fuzzyRank('jap', groups, (n) => n)).toEqual(['Japanese class', 'Trip to Japan'])
    expect(fuzzyRank('pl', groups, (n) => n)).toEqual(['Project plan']) // (a word that starts with it; not "Trip to Japan" or "Garden", which only contain it)
    expect(fuzzyRank('a', groups, (n) => n)).toEqual([]) // (no word starts with a: one letter inside a word is not a match)
    expect(fuzzyRank('ap', groups, (n) => n)).toEqual([]) // (two letters inside a word still is not)
    expect(fuzzyRank('apa', groups, (n) => n)).toEqual(['Trip to Japan', 'Japanese class']) // (three is)
    expect(fuzzyRank('pj', groups, (n) => n)).toEqual([]) // (letters picked out in order need three: "pj" is not "Project ... Japan")
  })
  it('does not match unrelated text', () => {
    expect(fuzzyScore('zebra', 'English 101')).toBeLessThan(0.4)
  })
  it('compares names ignoring case and accents', () => {
    expect(sameName('Café', 'cafe')).toBe(true)
  })
})

describe('folders', () => {
  const { folders } = seedData()
  it('collects descendants', () => {
    expect([...descendantIds(folders, 'school')].sort()).toEqual(['bio', 'eng101', 'school'])
  })
  it('prevents cycles', () => {
    expect(canReparent(folders, 'school', 'eng101')).toBe(false)
    expect(canReparent(folders, 'eng101', 'home')).toBe(true)
  })
  it('renders paths', () => {
    expect(pathLabel(folders, 'eng101')).toBe('School / English 101')
  })
})

describe('tasks', () => {
  const { folders, tasks: all } = seedData()
  const tasks = all.filter((t) => !t.id.startsWith('demo-past')) // (the month of finished history is for Overview)
  it('shows a parent folder\'s descendants', () => {
    const got = filterTasks(tasks, { type: 'folder', id: 'school' }, folders, true)
    expect(got.length).toBe(4)
  })
  it('hides done by default', () => {
    expect(filterTasks(tasks, { type: 'all' }, folders, false).some((t) => t.status === 'done')).toBe(false)
  })
  it('keeps archived completions in the archive but out of active views', () => {
    const archived = { ...tasks[0], status: 'done' as const, completedAt: Date.now(), archived: true }
    expect(filterTasks([archived], { type: 'all' }, folders, true)).toEqual([])
    expect(filterTasks([archived], { type: 'completed', period: 'all' }, folders, false)).toEqual([archived])
  })

  it('filters completed tasks by an inclusive custom completion-date range', () => {
    const completedAt = new Date(2026, 10, 12, 12).getTime()
    expect(completedDateMatches({ completedAt }, { type: 'completed', period: 'range', from: '2026-11-12', to: '2026-11-13' })).toBe(true)
    expect(completedDateMatches({ completedAt }, { type: 'completed', period: 'range', from: '2026-11-13', to: '2026-11-14' })).toBe(false)
    expect(completedDateMatches({ completedAt }, { type: 'completed', period: 'all' })).toBe(true)
  })
  it('keeps all ungrouped tasks in Unsorted, including dated and scheduled tasks', () => {
    const base = tasks[0]
    const items = [
      { ...base, id: 'unsorted', folderIds: [], due: null, day: null },
      { ...base, id: 'dated-unsorted', folderIds: [], due: '2026-11-15', day: null },
      { ...base, id: 'scheduled-unsorted', folderIds: [], due: null, day: '2026-11-15' },
      { ...base, id: 'grouped', folderIds: ['school'] },
    ]
    expect(filterTasks(items, { type: 'inbox' }, folders, true).map((t) => t.id)).toEqual([
      'unsorted', 'dated-unsorted', 'scheduled-unsorted',
    ])
  })
  it('only ever raises urgency from due dates', () => {
    expect(urgencyForDue(0.1, '2026-10-27', '2026-10-26')).toBeGreaterThan(0.7)
    expect(urgencyForDue(0.95, '2026-12-27', '2026-10-26')).toBe(0.95)
  })
  it('sorts by flow, heaviest first', () => {
    const sorted = sortTasks(tasks, 'flow', false)
    expect(weightOf(sorted[0])).toBeGreaterThanOrEqual(weightOf(sorted[1]))
  })
  it('sorts by size, biggest first, with the unsized last either way', () => {
    const base = tasks[0]
    const make = (id: string, size: 'quick' | 'small' | 'medium' | 'big' | null) => ({ ...base, id, title: id, size })
    const items = [make('none', null), make('q', 'quick'), make('b', 'big'), make('m', 'medium')]
    expect(sortTasks(items, 'size', false).map((t) => t.id)).toEqual(['b', 'm', 'q', 'none'])
    expect(sortTasks(items, 'size', true).map((t) => t.id)).toEqual(['q', 'm', 'b', 'none'])
  })
  it('uses a secondary sort key before the alphabetical tiebreaker', () => {
    const base = tasks[0]
    const make = (id: string, title: string, due: string) => ({ ...base, id, title, due, importance: 0.7 })
    const items = [make('later', 'Zebra', '2026-11-20'), make('sooner', 'Alpha', '2026-11-15')]
    expect(sortTasks(items, 'importance', false, [], 'due').map((t) => t.id)).toEqual(['sooner', 'later'])
  })
  it('uses alphabetical order when both sort keys tie, regardless of direction', () => {
    const base = tasks[0]
    const make = (id: string, title: string) => ({ ...base, id, title, importance: 0.7, due: '2026-11-15' })
    const items = [make('z', 'Zebra'), make('a', 'Alpha')]
    expect(sortTasks(items, 'importance', true, [], 'due').map((t) => t.id)).toEqual(['a', 'z'])
  })
  it('sorts by group name, then title, with ungrouped tasks last', () => {
    const base = tasks[0]
    const make = (id: string, title: string, folderIds: string[]) => ({ ...base, id, title, folderIds })
    const sorted = sortTasks(
      [make('z-school', 'Zebra', ['school']), make('a-life', 'Alpha', ['life']), make('a-school', 'Apple', ['school']), make('ungrouped', 'Aardvark', [])],
      'group',
      false,
      folders,
    )
    expect(sorted.map((t) => t.id)).toEqual(['a-life', 'a-school', 'z-school', 'ungrouped'])
    expect(sortTasks(sorted, 'group', true, folders).at(-1)?.id).toBe('ungrouped')
  })
})

import { detectContactIntent, matchPerson, contactLink, parseVCards } from './people'
import { groupTasks, layoutClusters, packCircles, relations } from './groups'
import { reorder, withoutFolder } from './folders'
import { boundsOf, fitView, stepSim, WATER_FEEL, type SimNode } from './flock'

describe('people', () => {
  it('detects who to call, email or text', () => {
    expect(detectContactIntent('Call Sarah about the lease')).toEqual({ verb: 'call', name: 'Sarah' })
    expect(detectContactIntent('email Dr Patel re: results')).toEqual({ verb: 'email', name: 'Dr Patel' })
    expect(detectContactIntent('Call mom tomorrow')).toEqual({ verb: 'call', name: 'mom' })
    expect(detectContactIntent('Text Sarah Lee')).toEqual({ verb: 'text', name: 'Sarah Lee' })
    expect(detectContactIntent('Buy milk')).toBeNull()
    expect(detectContactIntent('Call about the lease')).toBeNull()
  })
  it('matches known people by first name, with typos', () => {
    const { people } = seedData()
    expect(matchPerson(people, 'grandma')?.id).toBe('p-grandma')
    expect(matchPerson(people, 'Rose')?.id).toBe('p-grandma')
    expect(matchPerson(people, 'Zed')).toBeNull()
  })
  it('builds tel/mailto links', () => {
    expect(contactLink('call', { phone: '+1 (555) 010-2030', email: '' })?.href).toBe('tel:+15550102030')
    expect(contactLink('email', { phone: '1', email: '' })).toBeNull()
  })
  it('reads vCards', () => {
    const v = 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ada Lovelace\r\nTEL;TYPE=CELL:+44 20 7946 0000\r\nEMAIL:ada@example.com\r\nADR:;;1 Analytical St;London;;N1;UK\r\nEND:VCARD'
    expect(parseVCards(v)).toEqual([{ name: 'Ada Lovelace', phone: '+44 20 7946 0000', email: 'ada@example.com', address: '1 Analytical St, London, N1, UK' }])
  })
})

describe('grouping & flocking', () => {
  const { tasks: all, folders, people } = seedData()
  const tasks = all.filter((t) => !t.id.startsWith('demo-past'))
  it('groups tasks by top-level folder', () => {
    const g = groupTasks(tasks, 'folder', folders, people, '2026-10-26')
    expect(g.find((x) => x.label === 'School')?.taskIds.length).toBe(4)
    expect(g.reduce((n, x) => n + x.taskIds.length, 0)).toBe(tasks.length)
  })
  it('inside a folder, gathers by its subfolders and keeps the breadcrumb trail', () => {
    const g = groupTasks(tasks, 'folder', folders, people, '2026-10-26', 'school')
    const eng = g.find((x) => x.label === 'English 101')!
    expect(eng.path?.map((p) => p.name)).toEqual(['School', 'English 101'])
    expect(eng.taskIds.length).toBe(3)
    expect(g.find((x) => x.label === 'Biology')?.taskIds.length).toBe(1)
  })
  it('lays out clusters so no two touch', () => {
    const radii = [120, 80, 100, 60, 90]
    const c = layoutClusters(radii, 1.6)
    for (let i = 0; i < c.length; i++)
      for (let j = i + 1; j < c.length; j++) expect(Math.hypot(c[i].x - c[j].x, c[i].y - c[j].y)).toBeGreaterThan(radii[i] + radii[j])
  })
  it('packs bubbles of different sizes snugly with none overlapping', () => {
    const radii = [60, 30, 45, 25, 50, 35]
    const { pos, R } = packCircles(radii)
    for (let i = 0; i < radii.length; i++) for (let j = i + 1; j < radii.length; j++) expect(Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y)).toBeGreaterThanOrEqual(radii[i] + radii[j])
    expect(R).toBeLessThan(Math.sqrt(radii.reduce((s, r) => s + r * r, 0)) * 1.9)
  })
  it('relates tasks that share a folder or person', () => {
    const r = relations(tasks)
    expect(r.related.size).toBeGreaterThan(0)
  })
  it('pulls related nodes together and keeps unrelated ones apart', () => {
    const mk = (id: string, x: number): SimNode => ({ id, x, y: 0, vx: 0, vy: 0, hx: x, hy: 0, r: 30, pinned: false })
    const nodes = [mk('a', 0), mk('b', 400), mk('c', 800)]
    for (let i = 0; i < 400; i++) stepSim(nodes, { home: 0.002, magnet: 0.1, damping: 0.88 }, (x, y) => [x, y].sort().join() === 'a,b')
    expect(nodes[1].x - nodes[0].x).toBeLessThan(380)
    expect(Math.abs(nodes[2].x - 800)).toBeLessThan(5)
  })
  it('keeps overlapping nodes from stacking and reports bumps', () => {
    const mk = (id: string, x: number, vx: number): SimNode => ({ id, x, y: 0, vx, vy: 0, hx: x, hy: 0, r: 30, pinned: false })
    const nodes = [mk('a', 0, 3), mk('b', 50, -3)]
    let bumped = false
    for (let i = 0; i < 60; i++) bumped = stepSim(nodes, { home: 0.002, magnet: 0, damping: 0.88 }, () => false).bumps.length > 0 || bumped
    expect(bumped).toBe(true)
    expect(Math.abs(nodes[1].x - nodes[0].x)).toBeGreaterThan(50)
  })
  it('frames bounds into the viewport', () => {
    const b = boundsOf([{ x: -500, y: 0, r: 50 }, { x: 1500, y: 800, r: 50 }])!
    const v = fitView(b, 1000, 600)
    expect(v.scale).toBeLessThan(1)
    expect(-500 * v.scale + v.tx).toBeGreaterThan(0)
  })
  it('frames so the bubbles fill the width or the height, with just a small margin', () => {
    const b = boundsOf([{ x: 100, y: 100, r: 50 }, { x: 400, y: 250, r: 50 }])! // 400 x 250
    const v = fitView(b, 1000, 600, 18)
    const left = b.minX * v.scale + v.tx
    const right = 1000 - (b.maxX * v.scale + v.tx)
    const top = b.minY * v.scale + v.ty
    const bottom = 600 - (b.maxY * v.scale + v.ty)
    // one pair of sides sits at the margin; the other has more room
    expect(Math.min(left, right, top, bottom)).toBeCloseTo(18, 5)
    expect(Math.min(left, right)).toBeGreaterThanOrEqual(18 - 1e-6)
    expect(Math.min(top, bottom)).toBeGreaterThanOrEqual(18 - 1e-6)
  })
})

describe('water feel', () => {
  // pull a node 100px from home and watch it return; report the overshoot and settling time
  const run = (home: number, damping: number) => {
    const n: SimNode = { id: 'a', x: 100, y: 0, vx: 0, vy: 0, hx: 0, hy: 0, r: 30, pinned: false }
    let minX = 0
    let settled = -1
    for (let i = 0; i < 600; i++) {
      stepSim([n], { home, magnet: 0, damping }, () => false)
      minX = Math.min(minX, n.x)
      if (settled < 0 && Math.abs(n.x) < 2 && Math.abs(n.vx) < 0.05) settled = i
    }
    return { overshoot: -minX, settled }
  }
  it('used to rebound; the new water does not', () => {
    const old = run(0.012, 0.88)
    const now = run(WATER_FEEL.homeGrouped, WATER_FEEL.damping)
    expect(old.overshoot).toBeGreaterThan(5) // 0.88 bounced past home by ~9% of the pull
    expect(now.overshoot).toBeLessThan(2) // thick water: it eases in
    expect(now.settled).toBeGreaterThan(0)
    expect(now.settled).toBeLessThan(150) // ...and still arrives in a couple of seconds
  })
  it('free-mode bubbles are overdamped too', () => {
    const free = run(WATER_FEEL.homeFree, WATER_FEEL.dampingFree)
    expect(free.overshoot).toBeLessThan(1)
    expect(free.settled).toBeLessThan(420) // under ~7s even from a 100px shove
  })
})

describe('folder flowers', () => {
  it('cycles through every shape before repeating', async () => {
    const { SHAPE_CYCLE, shapeFor } = await import('./folders')
    const first = Array.from({ length: 12 }, (_, i) => shapeFor(i))
    expect(new Set(first).size).toBe(12)
    expect(shapeFor(12)).toBe(SHAPE_CYCLE[0])
  })
  it('gives every seed folder a shape', () => {
    for (const f of seedData().folders) expect(f.shape).toBeTruthy()
  })
})

describe('folder ordering', () => {
  it('inserts before a sibling', () => {
    const { folders } = seedData()
    const order = reorder(folders, 'life', null, 'school')
    expect(order.get('life')).toBe(0)
    expect(order.get('school')).toBe(1)
  })
})

import { nextAllowedDay, plannedDate, rolloverDay, matchesScope } from './tasks'

describe('repeating items never carry forward', () => {
  const base = seedData().tasks[0]
  const series = [
    { ...base, kind: 'task' as const, repeat: { freq: 'daily' as const, interval: 1, from: '2026-10-01' }, day: '2026-10-01', status: 'todo' as const, rollover: true },
    { ...base, kind: 'task' as const, repeat: { freq: 'daily' as const, interval: 1, from: '2026-10-01' }, day: '2026-10-01', status: 'todo' as const, rollover: true },
    { ...base, kind: 'task' as const, repeat: { freq: 'weekly' as const, interval: 1, from: '2026-10-01', byDay: [1] }, day: null, status: 'todo' as const, rollover: true },
  ]
  it('is never moved to a later day, however many days pass, and never multiplies', () => {
    for (const t of series) for (let i = 0; i < 90; i++) expect(rolloverDay(t, addDays('2026-10-02', i))).toBeNull()
  })
})

describe('day planning & rollover', () => {
  const base = seedData().tasks[0]
  // 2026-10-26 is a Monday
  const class_ = { ...base, status: 'todo' as const, day: '2026-10-26', due: '2026-11-06', days: [1, 3, 5], rollover: true }
  it('keeps the planned day separate from the deadline', () => {
    expect(plannedDate({ ...base, day: '2026-10-27', due: '2026-11-01' })).toBe('2026-10-27')
    expect(plannedDate({ ...base, day: null, due: '2026-11-01' })).toBe('2026-11-01')
    expect(matchesScope({ ...class_, day: '2026-10-27' }, { type: 'day', date: '2026-10-27' }, [])).toBe(true)
    expect(matchesScope({ ...class_, day: '2026-10-27' }, { type: 'day', date: '2026-11-06' }, [])).toBe(false)
  })
  it('does not move anything planned for today or later', () => {
    expect(rolloverDay(class_, '2026-10-26')).toBeNull()
    expect(rolloverDay({ ...class_, day: '2026-10-30' }, '2026-10-26')).toBeNull()
  })
  it('carries an unfinished task to today when unrestricted', () => {
    expect(rolloverDay({ ...class_, days: null }, '2026-10-27')).toBe('2026-10-27')
  })
  it('moves a Mon/Wed/Fri task to the next class day, never a skipped one', () => {
    expect(rolloverDay(class_, '2026-10-27')).toBe('2026-10-28') // Tue -> Wed
    expect(rolloverDay(class_, '2026-10-29')).toBe('2026-10-30') // Thu -> Fri
    expect(rolloverDay(class_, '2026-10-31')).toBe('2026-11-02') // Sat -> Mon
  })
  it('leaves it put when the next available day is past the deadline', () => {
    expect(rolloverDay({ ...class_, due: '2026-10-29' }, '2026-10-30')).toBeNull()
    expect(rolloverDay({ ...class_, due: '2026-10-27' }, '2026-10-27')).toBeNull()
  })
  it('respects "stay put" and finished tasks', () => {
    expect(rolloverDay({ ...class_, rollover: false }, '2026-10-28')).toBeNull()
    expect(rolloverDay({ ...class_, status: 'done' }, '2026-10-28')).toBeNull()
  })
  it('finds the next allowed weekday', () => {
    expect(nextAllowedDay('2026-10-27', [1, 3, 5])).toBe('2026-10-28')
    expect(nextAllowedDay('2026-10-27', null)).toBe('2026-10-27')
  })
})

describe('placing a dragged folder in the tree', () => {
  const mk = (id: string, parentId: string | null, sort: number) => ({ id, name: id, parentId, hue: 0, shape: 'blossom' as const, sort, createdAt: 0 })
  // School > (Eng, Bio), Home > Garden, Life
  const folders = [mk('school', null, 0), mk('eng', 'school', 0), mk('bio', 'school', 1), mk('home', null, 1), mk('garden', 'home', 0), mk('life', null, 2)]
  // dragging Bio: its row is left out; the slot is directly below Eng, in front of Home
  const rows = [
    { id: 'school', depth: 0 },
    { id: 'eng', depth: 1 },
    { id: 'home', depth: 0 },
    { id: 'garden', depth: 1 },
    { id: 'life', depth: 0 },
  ]
  it('keeps the same level when not pulled sideways', () => {
    expect(placeInTree(folders, 'bio', rows, 1, 1)).toMatchObject({ kind: 'slot', parentId: 'school', beforeId: null, depth: 1 })
  })
  it('pulling left climbs out one level, landing after the old parent', () => {
    expect(placeInTree(folders, 'bio', rows, 1, 0)).toMatchObject({ kind: 'slot', parentId: null, beforeId: 'home', depth: 0 })
  })
  it('pushing right nests under the row above', () => {
    expect(placeInTree(folders, 'bio', rows, 1, 2)).toMatchObject({ kind: 'slot', parentId: 'eng', beforeId: null, depth: 2 })
  })
  it('cannot go shallower than the row below, or deeper than one under the row above', () => {
    expect(placeInTree(folders, 'bio', rows, 2, 0).depth).toBe(1) // between home and garden: at least depth 1
    expect(placeInTree(folders, 'bio', rows, 0, 9).depth).toBe(1)
  })
  it('the top slot is always a root', () => {
    expect(placeInTree(folders, 'bio', rows, -1, 3)).toMatchObject({ kind: 'slot', parentId: null, beforeId: 'school', afterId: null })
  })
})

describe('ordinals', () => {
  it('suffixes days of the month', () => {
    const s = (n: number) => `${n}${ordinalSuffix(n)}`
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30, 31].map(s)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '30th', '31st'])
  })
})

describe('events and repeating tasks', () => {
  it('formats times', () => {
    expect([formatTime('15:30'), formatTime('09:00'), formatTime('00:05'), formatTime('12:00')]).toEqual(['3:30 pm', '9 am', '12:05 am', '12 pm'])
  })
  const habit = (log: string[], days: number[] | null = null) => ({
    ...seedData().tasks[0],
    kind: 'task' as const,
    log,
    day: null,
    repeat: days ? { freq: 'weekly' as const, interval: 1, byDay: days, from: '2026-03-01' } : { freq: 'daily' as const, interval: 1, from: '2026-03-01' },
  })
  it('counts the run back from today, and today still open does not break it', () => {
    expect(habitStreak(habit(['2026-03-10', '2026-03-09', '2026-03-08']), '2026-03-10')).toBe(3)
    expect(habitStreak(habit(['2026-03-09', '2026-03-08']), '2026-03-10')).toBe(2)
    expect(habitStreak(habit(['2026-03-08']), '2026-03-10')).toBe(0)
  })
  it('skips days the habit does not run', () => {
    // 2026-03-09 is a Monday; the habit runs Mon/Wed/Fri, so Tue/Thu/weekends are not misses
    expect(habitStreak(habit(['2026-03-06', '2026-03-09'], [1, 3, 5]), '2026-03-10')).toBe(2)
  })
})

describe('reminders', () => {
  const base = seedData().tasks[0]
  const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime()
  const now = at(2026, 3, 10, 12, 0)
  it('finds only due, unsent, unfinished reminders', () => {
    const t = (o: object) => ({ ...base, ...o })
    const due = dueReminders(
      [t({ id: 'a', remindAt: now - 1 }), t({ id: 'b', remindAt: now + 1 }), t({ id: 'c', remindAt: now - 1, reminded: true }), t({ id: 'd', remindAt: now - 1, status: 'done' }), t({ id: 'e', remindAt: null })],
      now,
    )
    expect(due.map((x) => x.id)).toEqual(['a'])
  })
  it('offers before-start choices for events, only in the future', () => {
    const ev = { ...base, kind: 'event' as const, day: '2026-03-10', time: '12:30' }
    expect(eventStart(ev)).toBe(at(2026, 3, 10, 12, 30))
    const ids = reminderPresets(ev, now).map((p) => p.id)
    expect(ids).toContain('at')
    expect(ids).toContain('10m')
    expect(ids).not.toContain('1h') // 11:30 has passed
    expect(reminderPresets({ ...base, day: null, due: null }, now).map((p) => p.id)).toEqual(['in1h', 'eve', 'morn'])
    // with a day or deadline, "relative to it" choices appear (no clock times to think about)
    expect(reminderPresets({ ...base, day: null, due: '2026-03-20' }, now).map((p) => p.id)).toEqual(expect.arrayContaining(['before0', 'before1', 'before7']))
  })
  it('words times plainly', () => {
    expect(formatReminder(at(2026, 3, 10, 18), now)).toBe('6 pm today')
    expect(formatReminder(at(2026, 3, 11, 9, 30), now)).toBe('9:30 am tomorrow')
  })
})

describe('recurrence', () => {
  const r = (o: object) => ({ freq: 'daily' as const, interval: 1, from: '2026-01-05', ...o })
  it('weekly on chosen days, every other week', () => {
    const rule = r({ freq: 'weekly', interval: 2, byDay: [1, 3] }) // 2026-01-05 is a Monday
    expect(occursOn(rule, '2026-01-05')).toBe(true)
    expect(occursOn(rule, '2026-01-07')).toBe(true)
    expect(occursOn(rule, '2026-01-12')).toBe(false) // the off week
    expect(occursOn(rule, '2026-01-19')).toBe(true)
    expect(occursOn(rule, '2026-01-04')).toBe(false) // before the start
  })
  it('monthly clamps to the last day, yearly handles leap days', () => {
    const m = r({ freq: 'monthly', from: '2026-01-31' })
    expect(occursOn(m, '2026-02-28')).toBe(true)
    expect(occursOn(m, '2026-03-31')).toBe(true)
    expect(occursOn(m, '2026-02-27')).toBe(false)
    const y = r({ freq: 'yearly', from: '2024-02-29' })
    expect(occursOn(y, '2025-02-28')).toBe(true)
    expect(occursOn(y, '2028-02-29')).toBe(true)
  })
  it('finds the next occurrence and describes itself', () => {
    expect(nextOccurrence(r({ freq: 'weekly', byDay: [5] }), '2026-01-06')).toBe('2026-01-09')
    expect(describeRecurrence(r({ freq: 'weekly', byDay: [1, 3, 5] }))).toBe('Every Mon, Wed, Fri')
    expect(describeRecurrence(r({ freq: 'weekly', byDay: [1, 2, 3, 4, 5] }))).toBe('Every weekday')
    expect(describeRecurrence(r({ freq: 'monthly', monthDay: 1 }))).toBe('Monthly on the 1st')
    expect(describeRecurrence(r({ interval: 3 }))).toBe('Every 3 days')
  })
})

describe('nth weekday of the month', () => {
  const r = { freq: 'monthly' as const, interval: 1, byDay: [2], nth: 3, from: '2026-01-01' }
  it('every third Tuesday', () => {
    expect(occursOn(r, '2026-10-20')).toBe(true) // Tue 20 Oct 2026 is the third Tuesday
    expect(occursOn(r, '2026-10-13')).toBe(false)
    expect(occursOn(r, '2026-10-27')).toBe(false)
    expect(occursOn(r, '2026-11-17')).toBe(true)
    expect(describeRecurrence(r)).toBe('Monthly on the 3rd Tuesday')
  })
  it('last Friday', () => {
    const last = { ...r, byDay: [5], nth: -1 }
    expect(occursOn(last, '2026-10-30')).toBe(true)
    expect(occursOn(last, '2026-10-23')).toBe(false)
    expect(describeRecurrence(last)).toBe('Monthly on the last Friday')
  })
  it('is understood when typed', () => {
    const q = parseQuickAdd('Book club every third tuesday 7pm', new Date(2026, 9, 27, 10, 0), { folders: [], people: [] })
    expect(q.repeat).toMatchObject({ freq: 'monthly', byDay: [2], nth: 3 })
    expect(q.title).toBe('Book club')
  })
})

describe('quick add', () => {
  const now = new Date(2026, 9, 27, 10, 0) // Tue 27 Oct 2026, 10:00
  const { folders, people } = seedData()
  const p = (s: string) => parseQuickAdd(s, now, { folders, people })
  it('reads a day and a time into an event', () => {
    const q = p('Call Sarah tomorrow at 3pm')
    expect(q).toMatchObject({ title: 'Call Sarah', kind: 'event', day: '2026-10-28', time: '15:00' })
    expect(p('Dentist friday 2:30pm')).toMatchObject({ title: 'Dentist', day: '2026-10-30', time: '14:30' })
  })
  it('knows deadlines from plans, and next weeks', () => {
    expect(p('Buy milk by friday')).toMatchObject({ title: 'Buy milk', due: '2026-10-30' })
    expect(p('Buy milk by friday').day).toBeUndefined()
    expect(p('Hand in essay next friday').due).toBe('2026-11-06') // (a date on its own is when it is due)
    expect(p('Submit essay oct 31')).toMatchObject({ title: 'Submit essay', due: '2026-10-31' })
    expect(p('Party in 3 days').due).toBe('2026-10-30')
  })
  it('time ranges', () => {
    expect(p('Team meeting 3-4:30pm tomorrow')).toMatchObject({ title: 'Team meeting', time: '15:00', endTime: '16:30', day: '2026-10-28' })
  })
  it('repeats', () => {
    expect(p('Stretch every day')).toMatchObject({ title: 'Stretch', kind: 'task', repeat: { freq: 'daily', interval: 1 } })
    expect(p('Yoga every mon/wed/fri 7am')).toMatchObject({ title: 'Yoga', time: '07:00', repeat: { freq: 'weekly', byDay: [1, 3, 5] } })
    expect(p('Water plants every 2 weeks').repeat).toMatchObject({ freq: 'weekly', interval: 2 })
    expect(p('Pay rent every month on the 1st').repeat).toMatchObject({ freq: 'monthly', monthDay: 1 })
  })
  it('reminders, prefixes and tags', () => {
    const rem = p('Remind me to call mom at 5pm')
    expect(rem.title).toBe('call mom')
    expect(rem.remindAt).toBe(new Date(2026, 9, 27, 17, 0).getTime())
    expect(rem.time).toBeUndefined()
    expect(p('idea: a poem about rain')).toMatchObject({ kind: 'idea', title: 'a poem about rain' })
    const tagged = p('Read chapters #English 101 @Rose next monday')
    expect(tagged.folderIds).toEqual(['eng101'])
    expect(tagged.personIds).toEqual(['p-grandma'])
    expect(tagged.due).toBe('2026-11-02')
    expect(tagged.title).toBe('Read chapters')
  })
  it('keeps Tag, Assign, Invite and Share as distinct local-language intents', () => {
    const linkedPeople = people.map((person) => person.id === 'p-grandma' ? { ...person, link: { userId: 'user-grandma', got: [] } } : person)
    const parse = (line: string) => parseQuickAdd(line, now, { folders, people: linkedPeople })
    expect(parse('Have Rose do the dishes tonight')).toMatchObject({ title: 'dishes', kind: 'event', action: { type: 'assign', personId: 'p-grandma' }, day: '2026-10-27', time: '20:00' })
    expect(parse('Invite Rose to the picnic')).toMatchObject({ title: 'picnic', kind: 'event', action: { type: 'invite', personId: 'p-grandma' } })
    expect(parse('Share the dishes with Rose')).toMatchObject({ title: 'dishes', action: { type: 'share', personId: 'p-grandma' }, personIds: [] })
    expect(parse('Do the dishes with Rose')).toMatchObject({ title: 'Do the dishes with Rose', personIds: ['p-grandma'] })
    expect(parse('Do the dishes with Rose').action).toBeUndefined()
    expect(parse('Tag Rose on the dishes')).toMatchObject({ title: 'dishes', personIds: ['p-grandma'] })
    expect(parse('Ask Rose about the dishes')).toMatchObject({ title: 'Ask Rose about the dishes' })
    expect(parse('Ask Rose about the dishes').action).toBeUndefined()
  })
  it('leaves plain text alone', () => {
    expect(p('Buy oat milk')).toMatchObject({ title: 'Buy oat milk', chips: [] })
  })
})

describe('search', () => {
  const { tasks, folders, people } = seedData()
  const ctx = { folders, people }
  const now = today() // the sample data is dated relative to today
  const hit = (q: string) => tasks.filter((t) => matchesQuery(t, q, ctx, now)).map((t) => t.title)
  it('finds words in the title, notes, groups, people and list items', () => {
    expect(hit('osmosis')).toEqual(['Lab report: osmosis'])
    expect(hit('biology')).toContain('Lab report: osmosis') // via its group
    expect(hit('rose')).toContain('Call grandma') // via the tagged person
    expect(hit('lemons')).toEqual(['Groceries']) // inside a list
    expect(hit('LAB   report')).toEqual(['Lab report: osmosis']) // any case, any spacing
    expect(hit('zzz')).toEqual([])
  })
  it('understands dates the way people type them', () => {
    const lab = tasks.find((t) => t.title.startsWith('Lab'))!
    const due = fromISO(lab.due!)
    const short = `${MONTHS[due.getMonth()].slice(0, 3)} ${due.getDate()}`
    expect(hit('tomorrow')).toContain('Lab report: osmosis')
    expect(hit(WEEKDAYS[due.getDay()])).toContain('Lab report: osmosis')
    expect(hit(short)).toContain('Lab report: osmosis')
    expect(hit(`${due.getDate()}${ordinalSuffix(due.getDate())}`)).toContain('Lab report: osmosis')
  })
  it('knows kinds and states', () => {
    expect(hit('bloomed')).toContain('Water the ferns')
  })
})

describe('names and addresses', () => {
  it('splits a full name into first and last', () => {
    expect(splitName('Sarah Lee')).toEqual({ first: 'Sarah', last: 'Lee' })
    expect(splitName('Dr. Anita Rao Patel')).toEqual({ first: 'Dr. Anita Rao', last: 'Patel' })
    expect(splitName('Madonna')).toEqual({ first: 'Madonna', last: '' })
    expect(splitName('')).toEqual({ first: '', last: '' })
  })
  it('reads a one-line address into parts', () => {
    expect(parseAddress('12 Elm Street, Springfield, IL 62704')).toEqual({ street: '12 Elm Street', city: 'Springfield', state: 'IL', zip: '62704' })
    expect(parseAddress('12 Elm St Springfield IL 62704')).toEqual({ street: '12 Elm St', city: 'Springfield', state: 'IL', zip: '62704' })
    expect(parseAddress('500 Oak Ave Apt 4B, Austin, tx 78701-1234')).toEqual({ street: '500 Oak Ave Apt 4B', city: 'Austin', state: 'TX', zip: '78701' })
    expect(parseAddress('62704')).toEqual({ street: '', city: '', state: '', zip: '62704' })
    expect(parseAddress('Springfield, IL')).toEqual({ street: '', city: 'Springfield', state: 'IL', zip: '' })
    expect(parseAddress('The Old Mill')).toEqual({ street: 'The Old Mill', city: '', state: '', zip: '' })
    expect(parseAddress('')).toEqual({ street: '', city: '', state: '', zip: '' })
  })
  it('puts the parts back together', () => {
    expect(composeAddress({ street: '12 Elm St', city: 'Springfield', state: 'IL', zip: '62704' })).toBe('12 Elm St, Springfield, IL 62704')
    expect(composeAddress({ street: '', city: 'Springfield', state: 'IL', zip: '' })).toBe('Springfield, IL')
  })
})

describe('event reminders: as many as you like', () => {
  const base = seedData().tasks[0]
  const ev = { ...base, kind: 'event' as const, day: '2026-03-10', time: '15:00', alerts: [1440, 60, 0], alertsDone: [] as string[] }
  const at = (d: number, h: number, mi = 0) => new Date(2026, 2, d, h, mi).getTime()
  const fire = (now: number, t = ev) => dueAlerts([t], now, (x) => eventStartsFor(x, now)).map((a) => a.minutes).sort((a, b) => b - a)
  it('labels them plainly', () => {
    expect([0, 5, 60, 120, 1440, 2880, 90].map(alertLabel)).toEqual(['At the time', '5 minutes before', '1 hour before', '2 hours before', '1 day before', '2 days before', '90 minutes before'])
  })
  it('each fires when its time comes, and only once', () => {
    expect(fire(at(9, 14))).toEqual([]) // before the day-before reminder
    expect(fire(at(9, 15, 1))).toEqual([1440])
    expect(fire(at(10, 14, 5))).toEqual([1440, 60]) // two are due together
    const start = at(10, 15)
    expect(fire(at(10, 14, 5), { ...ev, alertsDone: [`${start}:1440`] })).toEqual([60]) // one already went off
    expect(fire(at(10, 15, 1), { ...ev, alertsDone: [`${start}:1440`, `${start}:60`] })).toEqual([0])
  })
  it('goes quiet long after the event, and for finished events', () => {
    expect(fire(at(10, 17))).toEqual([])
    expect(fire(at(10, 14, 5), { ...ev, status: 'done' })).toEqual([])
  })
  it('a repeating event reminds for its coming occurrence', () => {
    const weekly = { ...ev, day: '2026-03-03', alerts: [60], repeat: { freq: 'weekly' as const, interval: 1, byDay: [2], from: '2026-03-03' } }
    expect(fire(at(10, 14, 30), weekly)).toEqual([60]) // Tue 10 Mar 15:00
    expect(eventStartsFor(weekly, at(10, 14, 30)).includes(at(10, 15))).toBe(true)
  })
})

import { dropSampleCopies } from './seed'
describe('sample data identity', () => {
  it('gives the same ids every time, so sync can recognise the samples', () => {
    expect(seedData().tasks.map((t) => t.id)).toEqual(seedData().tasks.map((t) => t.id))
  })
  it('removes stray copies of a sample but keeps the real one, and never a lone sample or a real task', () => {
    const real = seedData().tasks[3] // "Repot the lilac"
    const list = [real, { ...real, id: 'seed-900' }, { ...real, id: 'seed-901' }, { ...real, id: 'mine-1', title: 'Something I wrote' }, { ...real, id: 'abc', title: real.title }]
    expect(dropSampleCopies(list).map((t) => t.id)).toEqual([real.id, 'mine-1', 'abc'])
    // only copies, none with the real id: the oldest stays
    expect(dropSampleCopies([{ ...real, id: 'seed-900' }, { ...real, id: 'seed-50' }]).map((t) => t.id)).toEqual(['seed-50'])
    // a lone sample (even with an unfamiliar id) is left alone
    const lone = [{ ...real, id: 'seed-900' }]
    expect(dropSampleCopies(lone)).toBe(lone)
  })
})

import { remindFromRule } from './reminders'
describe('fuzzy reminders', () => {
  const now = new Date(2026, 9, 29, 10, 0)
  it('"a day before" needs no time: morning before, or the same clock time for an event', () => {
    expect(new Date(remindFromRule({ day: null, due: '2026-11-05', time: null }, 1, now.getTime())!).toString()).toContain('Nov 04 2026 09:00')
    expect(new Date(remindFromRule({ day: '2026-11-05', due: null, time: '15:30' }, 1, now.getTime())!).toString()).toContain('Nov 04 2026 15:30')
    expect(remindFromRule({ day: null, due: null, time: null }, 1, now.getTime())).toBeNull()
    expect(remindFromRule({ day: '2026-10-29', due: null, time: null }, 1, now.getTime())).toBeNull() // already past
  })
  it('understands "remind me a day before" and day parts in the quick-add line', () => {
    const ctx = { folders: [], people: [] }
    const a = parseQuickAdd('Pay rent nov 6 remind me a day before', now, ctx)
    expect(a.remindBefore).toBe(1)
    expect(a.title).toBe('Pay rent')
    expect(a.remindAt).toBeTruthy()
    const b = parseQuickAdd('Submit report nov 20 a week in advance', now, ctx)
    expect(b.remindBefore).toBe(7)
    const c = parseQuickAdd('Call mom remind me tomorrow evening', now, ctx)
    expect(new Date(c.remindAt!).getHours()).toBe(18)
    // a title that merely contains the words is left alone
    expect(parseQuickAdd('Buy gifts the day before christmas', now, ctx).remindBefore).toBeUndefined()
  })
})

describe('withoutFolder', () => {
  const f = (id: string, parentId: string | null) => ({ id, parentId }) as never
  it('lifts the groups inside up a level and only untags the items', () => {
    const folders = [f('top', null), f('mid', 'top'), f('leaf', 'mid')]
    const tasks = [{ folderIds: ['mid'] }, { folderIds: ['mid', 'other'] }, { folderIds: ['top'] }]
    const a = withoutFolder(folders, tasks, 'mid')
    expect(a.folders.map((x: { id: string; parentId: string | null }) => [x.id, x.parentId])).toEqual([['top', null], ['leaf', 'top']])
    expect(a.tasks.map((t) => t.folderIds)).toEqual([[], ['other'], ['top']])
    const b = withoutFolder(a.folders, a.tasks, 'top')
    expect((b.folders[0] as { parentId: string | null }).parentId).toBeNull()
  })
  it('can also remove the groups inside, and delete items left in no group', () => {
    const folders = [f('top', null), f('mid', 'top'), f('leaf', 'mid'), f('other', null)]
    const tasks = [{ folderIds: ['leaf'] }, { folderIds: ['mid', 'other'] }, { folderIds: ['top'] }]
    const r = withoutFolder(folders, tasks, 'mid', { groups: 'delete', items: 'delete' })
    expect(r.folders.map((x: { id: string }) => x.id)).toEqual(['top', 'other'])
    expect(r.tasks.map((t) => t.folderIds)).toEqual([['other'], ['top']])
    const k = withoutFolder(folders, tasks, 'mid', { groups: 'delete', items: 'keep' })
    expect(k.tasks.map((t) => t.folderIds)).toEqual([[], ['other'], ['top']])
  })
  it('can move the items to another group instead', () => {
    const folders = [f('top', null), f('mid', 'top'), f('dest', null)]
    const tasks = [{ folderIds: ['mid'] }, { folderIds: ['mid', 'dest'] }, { folderIds: ['top'] }]
    const r = withoutFolder(folders, tasks, 'mid', { groups: 'keep', items: 'move', moveTo: 'dest' })
    expect(r.tasks.map((t) => t.folderIds)).toEqual([['dest'], ['dest'], ['top']])
  })
  it('can move the groups inside to another group, or the top level', () => {
    const folders = [f('top', null), f('mid', 'top'), f('leaf', 'mid'), f('dest', null)]
    const a = withoutFolder(folders, [], 'mid', { groups: 'move', items: 'keep', moveGroupsTo: 'dest' })
    expect(a.folders.find((x: { id: string }) => x.id === 'leaf')).toMatchObject({ parentId: 'dest' })
    const b = withoutFolder(folders, [], 'mid', { groups: 'move', items: 'keep', moveGroupsTo: null })
    expect(b.folders.find((x: { id: string }) => x.id === 'leaf')).toMatchObject({ parentId: null })
  })
})

describe('wantsLetters', () => {
  const book = (names: string[]) => names.map((name) => ({ name }))
  it('keeps the A–Z headings for a book that is long enough and has some letter with a few people', () => {
    expect(wantsLetters(book(['Ann', 'Bob', 'Cy']))).toBe(false) // a handful: just clutter
    expect(wantsLetters(book(Array.from({ length: 13 }, (_, i) => `${String.fromCharCode(65 + i)} person`)))).toBe(false) // long, but every letter has one
    expect(wantsLetters(book(['Adam', 'Alice', 'Amy', ...Array.from({ length: 10 }, (_, i) => `${String.fromCharCode(66 + i)} person`)]))).toBe(true)
  })
})

describe('parseBirthday', () => {
  const now = new Date(2026, 10, 3)
  const p = (t: string, dayFirst = false) => parseBirthday(t, dayFirst, now)
  it('reads the usual ways of typing a date, with the year optional', () => {
    expect(p('Mar 4')).toBe('--03-04')
    expect(p('march 4th, 1990')).toBe('1990-03-04')
    expect(p('4 March 90')).toBe('1990-03-04')
    expect(p('3/4')).toBe('--03-04')
    expect(p('3/4/1990')).toBe('1990-03-04')
    expect(p('3-4-05')).toBe('2005-03-04')
    expect(p('1990-03-04')).toBe('1990-03-04')
    expect(p('--03-04')).toBe('--03-04')
    expect(p('Sept 9')).toBe('--09-09')
  })
  it('follows the day-first setting for numbers, and a first number over 12 is always a day', () => {
    expect(p('3/4', true)).toBe('--04-03')
    expect(p('25/12')).toBe('--12-25')
    expect(p('12/25')).toBe('--12-25')
  })
  it('allows 29 February without a year, but not on a year that has none, and rejects nonsense', () => {
    expect(p('Feb 29')).toBe('--02-29')
    expect(p('2/29/2001')).toBeUndefined()
    expect(p('2/29/2000')).toBe('2000-02-29')
    expect(p('Mar 32')).toBeUndefined()
    expect(p('13/13')).toBeUndefined()
    expect(p('soon')).toBeUndefined()
    expect(p('   ')).toBeNull()
  })
})

describe('yesterday, today and tomorrow', () => {
  it('are named wherever a day is named', () => {
    expect(dayLabel('2026-11-01', '2026-11-02')).toBe('Yesterday')
    expect(dayLabel('2026-11-02', '2026-11-02')).toBe('Today')
    expect(dayLabel('2026-11-03', '2026-11-02')).toBe('Tomorrow')
    expect(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04'].map((d) => dayHint(d, '2026-11-02'))).toEqual(['yesterday', 'today', 'tomorrow', null])
  })
  it('can be typed as a date', () => {
    const q = parseQuickAdd('Return the book yesterday', new Date(2026, 10, 2), { folders: [], people: [] })
    expect(q.due).toBe('2026-11-01')
  })
})

import { columnsFor, durationOf, formatDuration, freeGaps, patchDuration, patchStart, spanOnDay } from './schedule'
describe('day schedule maths', () => {
  it('derives duration from start and end, and keeps them linked', () => {
    expect(durationOf({ time: '09:00', endTime: '10:30' })).toBe(90)
    expect(durationOf({ time: '09:00', endTime: null })).toBeNull()
    expect(patchDuration({ time: '09:00', endTime: '10:00' }, 45)).toEqual({ endTime: '09:45' })
    expect(patchDuration({ time: null, endTime: null }, 45)).toEqual({ endTime: null })
    expect(patchStart({ time: '09:00', endTime: '10:30' }, '13:00')).toEqual({ time: '13:00', endTime: '14:30' })
    expect(patchStart({ time: '09:00', endTime: null }, '13:00')).toEqual({ time: '13:00', endTime: null })
    expect(patchDuration({ time: '23:00', endTime: null }, 180)).toEqual({ endTime: '23:59' })
  })
  it('formats and places events', () => {
    expect(formatDuration(90)).toBe('1 hr 30 min')
    expect(formatDuration(45)).toBe('45 min')
    expect(formatDuration(120)).toBe('2 hr')
    expect(spanOnDay({ kind: 'event', time: '09:00', endTime: null })).toEqual({ s: 540, e: 600 })
    expect(spanOnDay({ kind: 'task', time: '09:00', endTime: null })).toEqual({ s: 540, e: 600 }) // (the kind is only a layout: anything with a start time is at that time)
    expect(spanOnDay({ time: null, endTime: null })).toBeNull()
  })
  it('puts overlapping events side by side and finds the free gaps', () => {
    const spans = [{ s: 540, e: 600 }, { s: 570, e: 630 }, { s: 720, e: 780 }]
    expect(columnsFor(spans)).toEqual([{ col: 0, cols: 2 }, { col: 1, cols: 2 }, { col: 0, cols: 1 }])
    expect(freeGaps(spans)).toEqual([{ s: 630, e: 720 }])
  })
})

import { gapAround } from './schedule'
describe('fit to the gap', () => {
  it('reaches the neighbours, or the day edges when there are none', () => {
    expect(gapAround([{ s: 540, e: 600 }, { s: 780, e: 840 }], 660, 720)).toEqual({ from: 600, to: 780 })
    expect(gapAround([], 660, 720)).toEqual({ from: 480, to: 1080 })
    expect(gapAround([], 420, 1200)).toEqual({ from: 420, to: 1200 })
  })
})

import type { Scope } from './types'
import { hasPart, partsOf, pickOnly, toggleScope } from './scope'
describe('several filters at once', () => {
  const folders = [
    { id: 'a', name: 'A', parentId: null, hue: 1, sort: 0 },
    { id: 'b', name: 'B', parentId: null, hue: 2, sort: 1 },
  ] as never[]
  const mk = (folderIds: string[], personIds: string[]) => ({ folderIds, personIds, day: null, due: null }) as never
  it('adds, removes and collapses', () => {
    let s = toggleScope({ type: 'all' }, { type: 'folder', id: 'a' })
    expect(s).toEqual({ type: 'folder', id: 'a' })
    s = toggleScope(s, { type: 'person', id: 'p' })
    expect(partsOf(s)).toHaveLength(2)
    expect(hasPart(s, { type: 'person', id: 'p' })).toBe(true)
    s = toggleScope(s, { type: 'folder', id: 'a' })
    expect(s).toEqual({ type: 'person', id: 'p' })
    expect(toggleScope(s, { type: 'person', id: 'p' })).toEqual({ type: 'all' })
    expect(pickOnly({ type: 'folder', id: 'a' }, { type: 'folder', id: 'a' })).toEqual({ type: 'all' })
  })
  it('different kinds must all hold; several of a kind are alternatives', () => {
    const both: Scope = { type: 'multi', parts: [{ type: 'folder', id: 'a' }, { type: 'folder', id: 'b' }, { type: 'person', id: 'p' }] }
    expect(matchesScope(mk(['a'], ['p']), both, folders)).toBe(true)
    expect(matchesScope(mk(['b'], ['p']), both, folders)).toBe(true)
    expect(matchesScope(mk(['a'], []), both, folders)).toBe(false)
    expect(matchesScope(mk(['c'], ['p']), both, folders)).toBe(false)
  })
})

import { paletteOf, randomColour, roundPoints, stepMs } from './popgame'
describe('pop game', () => {
  it('uses the commonest colours, speeds up to a floor, and scores', () => {
    expect(paletteOf([1, 2, 2, 3, 3, 3, 4], 3)).toEqual([3, 2, 1])
    expect(stepMs(1)).toBeGreaterThan(stepMs(5))
    expect(stepMs(1)).toBeGreaterThanOrEqual(1000) // slow and easy to start with
    expect(stepMs(100)).toBeLessThanOrEqual(385) // never below its floor, and close to it by then
    // always quicker, but by less each round
    for (let r = 1; r < 25; r++) {
      expect(stepMs(r + 1)).toBeLessThan(stepMs(r) + 1)
      expect(stepMs(r) - stepMs(r + 1)).toBeGreaterThanOrEqual(stepMs(r + 1) - stepMs(r + 2) - 1)
    }
    expect(roundPoints(3, 1000, false)).toBeGreaterThan(roundPoints(3, 60_000, false))
    expect(roundPoints(3, 60_000, true)).toBe(60)
    for (let i = 0; i < 50; i++) expect(randomColour(3, 1)).not.toBe(1)
  })
})

import { firstColour, planRound } from './popgame'
describe('pop game keeps the pattern playable', () => {
  it('only starts with a colour there is a bubble for', () => {
    expect(firstColour([0, 0, 3])).toBe(2)
    expect(firstColour([0, 0, 0])).toBeNull()
  })
  it('never asks for a colour more often than there are bubbles, and replaces what was popped', () => {
    for (let i = 0; i < 40; i++) {
      const counts = [0, 1, 0]
      const { next, add } = planRound([1], counts, 1)
      const seq = [1, next]
      const have = counts.map((n, c) => n + add.filter((x) => x === c).length)
      seq.forEach((c) => expect(have[c]).toBeGreaterThanOrEqual(seq.filter((x) => x === c).length))
      expect(add.length).toBeGreaterThanOrEqual(1)
    }
    // plenty of bubbles: replaced one for one
    expect(planRound([0, 1], [3, 3, 3], 2).add).toHaveLength(2)
  })
})

import { orderInStage, planRank, topRank } from './progress'
describe('placing an item in a Progress column', () => {
  const col = (...r: (number | null)[]) => r.map((rank, i) => ({ id: 't' + i, rank }))
  it('orders by hand first, then the rest as given', () => {
    expect(orderInStage([{ rank: null }, { rank: 5 }, { rank: 1 }, { rank: null }]).map((t) => t.rank)).toEqual([1, 5, null, null])
  })
  it('the top is above everything, and the default', () => {
    expect(topRank([])).toBe(0)
    expect(topRank(col(null, null))).toBe(0)
    expect(topRank(col(10, 20, null))).toBeLessThan(10)
    expect(planRank(col(10, 20), 0).rank).toBeLessThan(10)
  })
  it('lands between its neighbours, or after the last', () => {
    expect(planRank(col(10, 20), 1).rank).toBe(15)
    expect(planRank(col(10, 20), 2).rank).toBeGreaterThan(20)
    expect(planRank(col(10, 20, null), 2).rank).toBeGreaterThan(20)
  })
  it('gives the items above the spot ranks when none were placed yet, so they keep their order', () => {
    const p = planRank(col(null, null, null), 2)
    expect(p.patches).toEqual({ t0: 0, t1: 1024 })
    expect(p.rank).toBe(2048)
  })
})

import { breakMessage, cooldownMs, EMPTY_GATE, isLocked, lock as lockGate } from './playlimit'
describe('play limit', () => {
  it('breaks get longer, to a ceiling, and start over after a quiet spell', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map((l) => cooldownMs(l) / 60_000)).toEqual([3, 5, 10, 15, 30, 30, 30])
    let g = EMPTY_GATE
    const lens: number[] = []
    for (let i = 0; i < 4; i++) {
      g = lockGate(g, 1000 + i * 10_000)
      lens.push((g.lockUntil - (1000 + i * 10_000)) / 60_000)
    }
    expect(lens).toEqual([3, 5, 10, 15])
    expect(isLocked(g, g.lockUntil - 1)).toBe(true)
    expect(isLocked(g, g.lockUntil)).toBe(false)
    const later = lockGate(g, g.lastLockAt + 4 * 3_600_000)
    expect((later.lockUntil - (g.lastLockAt + 4 * 3_600_000)) / 60_000).toBe(3)
  })
  it('says something kind about the break', () => {
    expect(breakMessage(5 * 60_000)).toBe('That was a fun little break! Let’s give it another 5 minutes until the next one.')
    expect(breakMessage(20_000)).toContain('1 minute ')
  })
})

import { remindersDue } from './reminders'
describe('a reminder for the day and another for the deadline', () => {
  const base = { draft: false, status: 'todo', remindAt: null, reminded: false, dueRemindAt: null, dueReminded: false } as never
  it('each goes off on its own', () => {
    const t = { ...(base as object), remindAt: 1000, dueRemindAt: 5000 } as never
    expect(remindersDue(t, 500)).toEqual([])
    expect(remindersDue(t, 2000)).toEqual(['do'])
    expect(remindersDue(t, 6000)).toEqual(['do', 'due'])
    expect(remindersDue({ ...(t as object), reminded: true } as never, 6000)).toEqual(['due'])
    expect(remindersDue({ ...(t as object), status: 'done' } as never, 6000)).toEqual([])
  })
  it('"a day before" counts from the deadline for the deadline reminder, and from the day to do it for the other', () => {
    const t = { day: '2099-03-10', due: '2099-03-20', time: null }
    const a = remindFromRule(t, 1, 0, 'do')!
    const b = remindFromRule(t, 1, 0, 'due')!
    expect(new Date(a).getDate()).toBe(9)
    expect(new Date(b).getDate()).toBe(19)
  })
})

import { effectiveUrgency, setAutoUrgency, urgencyRamp } from './tasks'
describe('auto urgency', () => {
  it('rises as the deadline nears, never lowers your own value, and can be switched off', () => {
    const now = '2026-10-26'
    expect(urgencyRamp(null, now)).toBe(0)
    expect(urgencyRamp('2026-12-01', now)).toBe(0)
    expect(urgencyRamp('2026-10-26', now)).toBeCloseTo(0.9, 5)
    expect(urgencyRamp('2026-10-25', now)).toBe(0.95)
    // always more as it gets closer
    let prev = 0
    for (let d = 14; d >= 0; d--) {
      const u = urgencyRamp(`2026-10-${26 + d}`.replace(/-(\d+)$/, (_, n) => '-' + String(Math.min(31, Number(n))).padStart(2, '0')), now)
      expect(u).toBeGreaterThanOrEqual(prev)
      prev = u
    }
    expect(effectiveUrgency({ urgency: 0.2, due: '2026-10-27', status: 'todo' }, now)).toBeGreaterThan(0.7)
    expect(effectiveUrgency({ urgency: 0.95, due: '2026-10-27', status: 'todo' }, now)).toBe(0.95)
    expect(effectiveUrgency({ urgency: 0.2, due: '2026-10-27', status: 'done' }, now)).toBe(0.2)
    setAutoUrgency(false)
    expect(effectiveUrgency({ urgency: 0.2, due: '2026-10-27', status: 'todo' }, now)).toBe(0.2)
    setAutoUrgency(true)
  })
})

import { scrollFor } from '../ui/pond/patternScroll'
describe('the pattern box follows the bubble being shown', () => {
  it('stays put while the bubble is in view, scrolls just far enough to bring it in, and goes back up', () => {
    // two rows showing (70px), bubbles 24px tall and rows 30px apart, 8px of padding above the first
    expect(scrollFor(0, 70, 8, 24)).toBe(0) // first row: in view
    expect(scrollFor(0, 70, 38, 24)).toBe(0) // second row: in view
    expect(scrollFor(0, 70, 68, 24)).toBe(30) // a third row: the first row slides out of sight, rows 2 and 3 show
    expect(scrollFor(30, 70, 68, 24)).toBe(30) // already there
    expect(scrollFor(30, 70, 8, 24)).toBe(0) // back to the first row
  })
})

import { isLink, mapsUrl } from './place'
describe('where an item is', () => {
  it('opens a link as it is and a place as a map search', () => {
    expect(isLink('https://meet.example.com/abc')).toBe(true)
    expect(isLink('www.zoom.us/j/123')).toBe(true)
    expect(isLink('Room 4B')).toBe(false)
    expect(mapsUrl('https://meet.example.com/abc')).toBe('https://meet.example.com/abc')
    expect(mapsUrl('www.zoom.us/j/123')).toBe('https://www.zoom.us/j/123')
    expect(mapsUrl('12 Oak St, Springfield')).toBe('https://www.google.com/maps/search/?api=1&query=12%20Oak%20St%2C%20Springfield')
  })
})

import type { Recurrence } from './types'
import { describeRecurrence as describeR, occursOn as occurs, seriesEnd } from './recurrence'
describe('repeats that end, and skipped days', () => {
  const daily = { freq: 'daily', interval: 1, from: '2026-10-01' } as const
  it('stop on their end date', () => {
    const r = { ...daily, until: '2026-10-05' }
    expect(occurs(r, '2026-10-05')).toBe(true)
    expect(occurs(r, '2026-10-06')).toBe(false)
    expect(seriesEnd(r)).toBe('2026-10-05')
  })
  it('stop after a number of times (every other day, 3 times)', () => {
    const r = { freq: 'daily', interval: 2, from: '2026-10-01', count: 3 } as const
    expect([1, 3, 5, 7].map((d) => occurs(r, `2026-10-0${d}`))).toEqual([true, true, true, false])
    expect(seriesEnd(r)).toBe('2026-10-05')
    // weekly, on Tuesdays and Thursdays, 4 times
    const w: Recurrence = { freq: 'weekly', interval: 1, byDay: [2, 4], from: '2026-10-05', count: 4 }
    expect(seriesEnd(w)).toBe('2026-10-15')
  })
  it('the earlier of the date and the count wins', () => {
    expect(seriesEnd({ ...daily, count: 10, until: '2026-10-03' })).toBe('2026-10-03')
    expect(seriesEnd({ ...daily, count: 2, until: '2026-12-31' })).toBe('2026-10-02')
  })
  it('pass over a skipped day, which still counts toward the total', () => {
    const r = { ...daily, count: 3, skip: ['2026-10-02'] }
    expect([1, 2, 3, 4].map((d) => occurs(r, `2026-10-0${d}`))).toEqual([true, false, true, false])
  })
  it('say so', () => {
    expect(describeR({ ...daily, count: 10 })).toBe('Every day, 10 times')
    expect(describeR({ ...daily, until: '2026-10-05' })).toMatch(/^Every day, until /)
  })
})

describe('quick add: where it happens', () => {
  const ctx = { folders: [], people: [] }
  const now = new Date(2026, 9, 27, 10, 0)
  const q = (s: string) => parseQuickAdd(s, now, ctx)
  it('takes a trailing "at <place>"', () => {
    const a = q('Dentist friday 2pm at Main St')
    expect(a.place).toBe('Main St')
    expect(a.title).toBe('Dentist')
    expect(a.time).toBe('14:00')
    expect(a.chips).toContain('At Main St')
    expect(q("Lunch at Joe's Cafe").place).toBe("Joe's Cafe")
    expect(q('Meet at the office tomorrow').place).toBe('the office')
    expect(q('Study at home').place).toBe('home')
    expect(q('Concert at Madison Square Garden friday 8pm').place).toBe('Madison Square Garden')
  })
  it('leaves a time, or an ordinary phrase, alone', () => {
    const a = q('Pick up milk at 5pm')
    expect(a.place).toBeUndefined()
    expect(a.time).toBe('17:00')
    expect(q('Look at the budget').place).toBeUndefined()
    expect(q('Look at the budget').title).toBe('Look at the budget')
    expect(q('At Main St').place).toBeUndefined() // nothing left for a title
  })
})

describe('quick add: a tag that names nothing', () => {
  it('stays in the title and never loops (typing "@S" or "#x" with no such person or group used to hang the app)', () => {
    const ctx = { folders: [], people: [] }
    const a = parseQuickAdd('Call @S', new Date(2026, 5, 10), ctx)
    expect(a.title).toBe('Call @S')
    expect(a.personIds).toEqual([])
    const b = parseQuickAdd('Plan #nothing here @nobody', new Date(2026, 5, 10), ctx)
    expect(b.title).toContain('#nothing')
    expect(b.title).toContain('@nobody')
  })
})

describe('a group whose parent is not here', () => {
  it('stands at the top (a subgroup shared on its own)', async () => {
    const { childrenOf } = await import('./folders')
    const f = (id: string, parentId: string | null, sort = 0) => ({ id, name: id, parentId, hue: 285, shape: 'blossom', sort, createdAt: 0 }) as never
    const tops = childrenOf([f('shared', 'not-here'), f('own', null, 1), f('kid', 'own')], null).map((x) => x.id)
    expect(tops).toEqual(['shared', 'own'])
    expect(childrenOf([f('shared', 'not-here'), f('own', null, 1), f('kid', 'own')], 'own').map((x) => x.id)).toEqual(['kid'])
  })
})

describe('quick add: due dates and times', () => {
  const now = new Date(2026, 9, 28, 10, 0)
  const ctx = { folders: [], people: [] }
  it('a date with "due" and a time is a deadline with a time, not an event', () => {
    const q = parseQuickAdd('Hand in essay due friday 6pm', now, ctx)
    expect(q).toMatchObject({ title: 'Hand in essay', due: '2026-10-30', dueTime: '18:00' })
    expect(q.time).toBeUndefined()
    expect(q.kind).toBeUndefined()
  })
  it('a day with a time is a time to be at it (an event), and a day alone is a due date', () => {
    expect(parseQuickAdd('Dentist friday 2:30pm', now, ctx)).toMatchObject({ day: '2026-10-30', time: '14:30', kind: 'event' })
    expect(parseQuickAdd('Buy milk friday', now, ctx)).toMatchObject({ due: '2026-10-30' })
  })
})

describe('reminderPending', () => {
  it('is true only while a reminder, deadline reminder or alert is waiting', async () => {
    const { reminderPending } = await import('./tasks')
    const base = { remindAt: null, reminded: false, dueRemindAt: null, dueReminded: false, alerts: [] as number[] }
    expect(reminderPending(base)).toBe(false)
    expect(reminderPending({ ...base, remindAt: 5 })).toBe(true)
    expect(reminderPending({ ...base, remindAt: 5, reminded: true })).toBe(false)
    expect(reminderPending({ ...base, dueRemindAt: 5 })).toBe(true)
    expect(reminderPending({ ...base, alerts: [10] })).toBe(true)
  })
})

describe('tags in the order they were typed, and tag suggestions', () => {
  const { folders, people } = seedData()
  it('keeps groups and people in typed order', async () => {
    const { parseQuickAdd } = await import('./quickadd')
    const sarah = people.find((p) => p.name.startsWith('Grandma'))!
    const q = parseQuickAdd(`call @${sarah.name.split(' ')[0]} #Life`, new Date(2026, 10, 6), { folders, people })
    expect(q.tagOrder).toEqual([sarah.id, folders.find((f) => f.name === 'Life')!.id])
    expect(q.chips.slice(0, 2)).toEqual([`@${sarah.name.split(' ')[0]}`, '#Life'])
  })
  it('orders a task’s tags by when they were added', async () => {
    const { tagsOf } = await import('./tasks')
    expect(tagsOf({ folderIds: ['f1'], personIds: ['p1'], tagOrder: ['p1', 'f1'] }).map((x) => x.id)).toEqual(['p1', 'f1'])
    expect(tagsOf({ folderIds: ['f1', 'f2'], personIds: ['p1'] }).map((x) => x.id)).toEqual(['f1', 'f2', 'p1'])
  })
  it('suggests existing groups and people while one is being typed', async () => {
    const { suggestTags } = await import('./quickadd')
    expect(suggestTags('buy milk #lif', { folders, people })[0]).toEqual({ label: '#Life', text: 'buy milk #Life ' })
    expect(suggestTags('buy milk #Life', { folders, people })).toEqual([]) // (already whole)
    expect(suggestTags('buy milk', { folders, people })).toEqual([])
    expect(suggestTags('ring @gran', { folders, people })[0].label).toBe('@Grandma Rose')
  })
})

describe('progress percentages', () => {
  it('spreads the middle columns evenly unless told, keeping 0 first and 100 last and the rest rising', async () => {
    const { percentsFor, stageForPercent, progressOf, percentOfCount } = await import('./progress')
    expect(percentsFor(3)).toEqual([0, 1, 100])
    expect(percentsFor(4)).toEqual([0, 1, 51, 100])
    expect(percentsFor(5)).toEqual([0, 1, 34, 67, 100])
    expect(percentsFor(3, [9, 20, 9])).toEqual([0, 20, 100])
    expect(percentsFor(4, [0, 70, 40, 0])).toEqual([0, 70, 71, 100]) // (never equal or out of order)
    expect(stageForPercent(0, [0, 1, 100])).toBe(0)
    expect(stageForPercent(1, [0, 1, 100])).toBe(1)
    expect(stageForPercent(99, [0, 1, 100])).toBe(1)
    expect(stageForPercent(100, [0, 1, 100])).toBe(2)
    expect(progressOf({ status: 'done', progress: 10 })).toBe(100)
    expect(progressOf({ status: 'doing' })).toBe(50)
    expect(progressOf({ status: 'todo', progress: 130 })).toBe(100)
    expect(percentOfCount(12, 20)).toBe(60)
    expect(percentOfCount(3, 0)).toBe(0)
  })
})

describe('people named in quick add without an @', () => {
  const person = (id: string, name: string, favorite = false) => ({ id, name, favorite, hue: 285, phone: '', email: '', address: '', notes: '', createdAt: 0 }) as never
  const parse = async (text: string, people: unknown[]) => (await import('./quickadd')).parseQuickAdd(text, new Date(2026, 10, 6), { folders: [], people: people as never })
  it('tags a capitalised first or full name, and leaves the name in the title', async () => {
    const people = [person('a', 'Sarah Lee'), person('b', 'Tom Hart')]
    const q = await parse('Call Sarah about the order', people)
    expect(q.personIds).toEqual(['a'])
    expect(q.chips).toContain('@Sarah')
    expect(q.title).toBe('Call Sarah about the order')
    expect((await parse('Lunch with Tom Hart tomorrow', people)).personIds).toEqual(['b'])
  })
  it('ignores words that are not capitalised, and short names', async () => {
    const people = [person('a', 'Mark Lee'), person('b', 'Jo Kim')]
    expect((await parse('mark the exam', people)).personIds).toEqual([])
    expect((await parse('Ask Jo about it', people)).personIds).toEqual([])
  })
  it('puts favourites first when a first name is shared, and skips it when it cannot tell', async () => {
    expect((await parse('Text Sam', [person('a', 'Sam Lee'), person('b', 'Sam Roe', true)])).personIds).toEqual(['b'])
    expect((await parse('Text Sam', [person('a', 'Sam Lee'), person('b', 'Sam Roe')])).personIds).toEqual([])
    expect((await parse('Text Sam Lee', [person('a', 'Sam Lee'), person('b', 'Sam Roe')])).personIds).toEqual(['a'])
  })
  it('does not tag someone twice when they were also typed with an @, and keeps the order typed', async () => {
    const people = [person('a', 'Sarah Lee'), person('b', 'Tom Hart')]
    const q = await parse('Ask Tom and @Sarah', people)
    expect(q.personIds.sort()).toEqual(['a', 'b'])
    expect(q.tagOrder).toEqual(['b', 'a'])
  })
})

describe('quick add and possessive day names', () => {
  const parse = async (text: string) => (await import('./quickadd')).parseQuickAdd(text, new Date(2026, 10, 6), { folders: [], people: [] })
  it('does not read a day that owns something ("Monday’s lesson plan") as a date', async () => {
    for (const t of ['prepare Monday’s lesson plan', "prepare Monday's lesson plan", 'review tomorrow’s agenda', 'grade Friday’s quiz']) {
      const q = await parse(t)
      expect(q.day ?? null).toBeNull()
      expect(q.due ?? null).toBeNull()
      expect(q.title).toBe(t)
    }
  })
  it('still reads a plain day', async () => {
    const q = await parse('prepare the lesson plan on Monday')
    expect(q.title).toBe('prepare the lesson plan')
    expect(q.due ?? q.day).toBeTruthy()
  })
})

describe('quick add: places, a bare time, removed detections, titles as typed', () => {
  const parse = async (text: string, opts?: { skip?: string[]; keepTitle?: boolean }, now = new Date(2026, 10, 6, 10, 0)) =>
    (await import('./quickadd')).parseQuickAdd(text, now, { folders: [], people: [] }, opts)
  it('finds a place named in lower case, or with capitals', async () => {
    expect((await parse('Check-up at downtown clinic')).place).toBe('downtown clinic')
    expect((await parse('Walk at Central Park')).place).toBe('Central Park')
    expect((await parse('Pick up a prescription at the pharmacy')).place).toBe('the pharmacy')
    expect((await parse('look at the park')).place).toBeUndefined()
    expect((await parse('look at the budget')).place).toBeUndefined()
    expect((await parse('Check-up at downtown clinic')).title).toBe('Check-up')
  })
  it('turns "at 5pm remind me to pick up the kids" into a reminder for 5pm today', async () => {
    const q = await parse('at 5pm remind me to pick up the kids')
    expect(q.title).toBe('pick up the kids')
    expect(q.remindAt).toBe(new Date(2026, 10, 6, 17, 0).getTime())
  })
  it('gives a time with no day today (tomorrow once it has passed), as a chip of its own', async () => {
    const q = await parse('Call the bank at 3pm')
    expect(q.time).toBe('15:00')
    expect(q.day).toBe('2026-11-06')
    expect(q.detected.map((d) => d.key)).toEqual(['date', 'time'])
    expect(q.detected[0].label).toBe('Today')
    const late = await parse('Call the bank at 8am')
    expect(late.day).toBe('2026-11-07')
    expect(late.detected[0].label).toBe('Tomorrow')
  })
  it('a removed detection leaves its words in the title and its field unset', async () => {
    const q = await parse('Lunch with the team at Panera friday 12pm', { skip: ['place'] })
    expect(q.place).toBeUndefined()
    expect(q.title).toContain('at Panera')
    const noTime = await parse('Dentist friday 2:30pm', { skip: ['time'] })
    expect(noTime.time).toBeUndefined()
    expect(noTime.title).toContain('2:30pm')
  })
  it('keeps the title exactly as typed while still reading the fields', async () => {
    const q = await parse('Dentist friday 2:30pm at downtown clinic', { keepTitle: true })
    expect(q.title).toBe('Dentist friday 2:30pm at downtown clinic')
    expect(q.time).toBe('14:30')
    expect(q.place).toBe('downtown clinic')
  })
})

describe('edge dots for off-screen items', () => {
  it('puts a dot where a line from the middle to the item crosses the frame, for items wholly out of view only', async () => {
    const { edgeDots } = await import('./edges')
    const view = { scale: 1, tx: 0, ty: 0 }
    const pts = [
      { id: 'in', x: 300, y: 200, r: 40, hue: 10 }, // on screen
      { id: 'half', x: 820, y: 200, r: 40, hue: 10 }, // partly in view (its edge is still on screen): no dot
      { id: 'right', x: 1600, y: 200, r: 40, hue: 20 }, // straight right of the middle
      { id: 'below', x: 600, y: 1500, r: 40, hue: 30 },
    ]
    const d = edgeDots(pts, view, 800, 400, { inset: 10 })
    expect(d.map((x) => x.id).sort()).toEqual(['below', 'right'])
    const right = d.find((x) => x.id === 'right')!
    expect(right.x).toBeCloseTo(790, 0) // on the right frame
    expect(right.y).toBeCloseTo(200, 0) // level with it: the line from the middle is horizontal
    const below = d.find((x) => x.id === 'below')!
    expect(below.y).toBeCloseTo(390, 0)
    expect(below.x).toBeGreaterThan(400) // leans toward where it is (right of the middle)
  })
  it('follows the canvas: moving it brings a dot in and takes it away', async () => {
    const { edgeDots } = await import('./edges')
    const pt = [{ id: 'a', x: 1000, y: 200, r: 30, hue: 0 }]
    expect(edgeDots(pt, { scale: 1, tx: 0, ty: 0 }, 800, 400)).toHaveLength(1)
    expect(edgeDots(pt, { scale: 1, tx: -400, ty: 0 }, 800, 400)).toEqual([]) // panned: now in view
  })
})

describe('reminders still to come', () => {
  it('are noticed, so an item is not finished off behind their back', () => {
    const t = { remindAt: 2_000, reminded: false, dueRemindAt: null, dueReminded: false }
    expect(hasPendingReminder(t, 1_000)).toBe(true)
    expect(hasPendingReminder({ ...t, reminded: true }, 1_000)).toBe(false)
    expect(hasPendingReminder(t, 3_000)).toBe(false)
    expect(hasPendingReminder({ ...t, remindAt: null, dueRemindAt: 5_000 }, 1_000)).toBe(true)
  })
})

describe('a night owl\'s day (grace) and the Overdue filter', () => {
  afterEach(() => {
    vi.useRealTimers()
    setDayEnds(4)
  })
  const mk = (over: Record<string, unknown>) => ({ ...seedData().tasks[0], status: 'todo', repeat: null, draft: false, archived: false, kind: 'task', day: null, due: null, time: null, endTime: null, ...over }) as ReturnType<typeof seedData>['tasks'][number]
  it('yesterday is not late until the day-end hour; after it, it is', () => {
    setDayEnds(4)
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 5, 11, 1, 30)) // 1:30 a.m. on the 11th: still the 10th for someone up
    expect(graceToday()).toBe('2026-06-10')
    const due10 = mk({ due: '2026-06-10' })
    const due9 = mk({ due: '2026-06-09' })
    expect(isOverdue(due10)).toBe(false)
    expect(isOverdue(due9)).toBe(true)
    vi.setSystemTime(new Date(2026, 5, 11, 4, 0))
    expect(graceToday()).toBe('2026-06-11')
    expect(isOverdue(due10)).toBe(true)
    setDayEnds(0) // no grace: the day ends at midnight
    vi.setSystemTime(new Date(2026, 5, 11, 1, 30))
    expect(isOverdue(due10)).toBe(true)
  })
  it('the Overdue filter holds open late tasks and ended events, and nothing else', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 5, 11, 12, 0))
    const late = mk({ id: 'a', due: '2026-06-01' })
    const ended = mk({ id: 'b', kind: 'event', day: '2026-06-11', time: '09:00', endTime: '10:00' })
    const coming = mk({ id: 'c', kind: 'event', day: '2026-06-11', time: '15:00', endTime: '16:00' })
    const done = mk({ id: 'd', due: '2026-06-01', status: 'done' })
    const undated = mk({ id: 'e' })
    const habit = mk({ id: 'f', day: '2026-06-01', repeat: { freq: 'weekly', every: 1, from: '2026-06-01' } })
    const only = (ts: ReturnType<typeof mk>[]) => ts.filter(scopeMatcher({ type: 'overdue' }, [])).map((t) => t.id)
    expect(only([late, ended, coming, done, undated, habit])).toEqual(['a', 'b'])
    expect([late, ended, coming, done, undated, habit].filter(isLate).length).toBe(2)
  })
})

describe('the colours an item in several groups wears', () => {
  const folders = [
    { id: 'a', name: 'A', parentId: null, hue: 10, shape: 'blossom', sort: 0, createdAt: 0 },
    { id: 'b', name: 'B', parentId: null, hue: 120, shape: 'blossom', sort: 1, createdAt: 0 },
    { id: 'c', name: 'C', parentId: 'b', hue: 220, shape: 'blossom', sort: 2, createdAt: 0 },
    { id: 'd', name: 'D', parentId: null, hue: 300, shape: 'blossom', sort: 3, createdAt: 0 },
  ] as never[]
  const t = { folderIds: ['a', 'b', 'c', 'd'], personIds: [] as string[], tagOrder: ['a', 'd', 'c', 'b'] }
  it('the main colour is the group given first; the others follow in tag order', () => {
    const l = groupLook(t, folders)
    expect(l.main?.id).toBe('a')
    expect(l.extras.map((f) => f.id)).toEqual(['d', 'c', 'b'])
    // reordering the tags only reorders the extras
    expect(groupLook({ ...t, tagOrder: ['d', 'b', 'a', 'c'] }, folders).main?.id).toBe('a')
  })
  it('a group being viewed comes first for the items in it, and the one given first becomes an extra', () => {
    const l = groupLook(t, folders, { type: 'folder', id: 'd' })
    expect(l.main?.id).toBe('d')
    expect(l.extras.map((f) => f.id)).toEqual(['a', 'c', 'b'])
    // viewing a group whose subgroup the item is in: the subgroup leads
    expect(groupLook({ folderIds: ['a', 'c'], personIds: [], tagOrder: [] }, folders, { type: 'folder', id: 'b' }).main?.id).toBe('c')
    // an item not in the viewed group is unchanged
    expect(groupLook({ folderIds: ['a'], personIds: [], tagOrder: [] }, folders, { type: 'folder', id: 'd' }).main?.id).toBe('a')
  })
  it('no groups, no colours; at most four others are listed', () => {
    expect(groupLook({ folderIds: [], personIds: [], tagOrder: [] }, folders)).toEqual({ main: null, extras: [] })
    const many = Array.from({ length: 7 }, (_, i) => ({ id: `g${i}`, name: `G${i}`, parentId: null, hue: i * 30, shape: 'blossom', sort: i, createdAt: 0 })) as never[]
    expect(groupLook({ folderIds: many.map((f: { id: string }) => f.id), personIds: [], tagOrder: [] }, many).extras).toHaveLength(MAX_DOTS)
  })
})

describe('where an item in several groups shows', () => {
  const folders = [
    { id: 'a', name: 'A', parentId: null, hue: 10, shape: 'blossom', sort: 0, createdAt: 0 },
    { id: 'b', name: 'B', parentId: 'a', hue: 120, shape: 'blossom', sort: 1, createdAt: 0 },
    { id: 'c', name: 'C', parentId: null, hue: 220, shape: 'blossom', sort: 2, createdAt: 0 },
  ] as never[]
  it('has an instance in each group, the first keyed by the item itself', () => {
    expect(instancesOf({ id: 't', folderIds: ['a', 'c'] }, folders)).toEqual([{ key: 't', folderId: 'a' }, { key: 't@c', folderId: 'c' }])
    expect(instancesOf({ id: 't', folderIds: [] }, folders)).toEqual([{ key: 't', folderId: 'none' }])
    expect(realId('t@c')).toBe('t')
    expect(groupOfKey('t@c')).toBe('c')
    expect(groupOfKey('t')).toBeUndefined()
  })
  it('while a group is viewed, only the places inside it show', () => {
    expect(instancesOf({ id: 't', folderIds: ['c', 'b'] }, folders, { type: 'folder', id: 'a' })).toEqual([{ key: 't@b', folderId: 'b' }])
    expect(instancesOf({ id: 't', folderIds: ['c', 'b'] }, folders, { type: 'all' }).length).toBe(2)
  })
})

describe('habits are repeating tasks', () => {
  it('an older habit becomes a task that repeats (every day, or on the weekdays it ran), and anything else is left alone', () => {
    const made = new Date(2026, 2, 4).getTime()
    expect(withoutHabit({ kind: 'habit', createdAt: made, repeat: null, days: null })).toMatchObject({ kind: 'task', repeat: { freq: 'daily', interval: 1, from: '2026-03-04' }, days: null })
    expect(withoutHabit({ kind: 'habit', createdAt: made, repeat: null, days: [1, 3] })).toMatchObject({ kind: 'task', repeat: { freq: 'weekly', byDay: [1, 3] } })
    const own = { freq: 'weekly', interval: 2, from: '2026-01-01' }
    expect(withoutHabit({ kind: 'habit', createdAt: made, repeat: own })).toMatchObject({ kind: 'task', repeat: own })
    const plain = { kind: 'list', repeat: null }
    expect(withoutHabit(plain)).toBe(plain)
    expect(normalizeTask({ id: 'x', kind: 'habit', createdAt: made }).kind).toBe('task')
  })
})

describe('dragging in a list sorted by priority', () => {
  const t = (id: string, importance: number, over: Partial<Task> = {}): Task => ({ ...(seedData().tasks[0] as Task), id, title: id, importance, urgency: 0.3, due: null, day: null, status: 'todo', ...over })
  const order = (tasks: Task[]) => sortTasks(tasks, 'flow', false).map((x) => x.id)
  const apply = (all: Task[], id: string, shown: string[], at: number, key: 'flow' | 'importance' = 'flow') => {
    const dragged = all.find((x) => x.id === id)!
    const others = shown.filter((x) => x !== id).map((x) => all.find((y) => y.id === x)!)
    const plan = priorityDrop(others, at, dragged, key)!
    return all.map((x) => (x.id === id ? { ...x, importance: plan.importance, tie: plan.ties[x.id] ?? x.tie } : x.id in plan.ties ? { ...x, tie: plan.ties[x.id] } : x))
  }
  it('puts it halfway between the items above and below, and changes nobody else', () => {
    const all = [t('a', 0.9), t('b', 0.7), t('c', 0.5), t('d', 0.1)]
    const out = apply(all, 'd', ['a', 'b', 'c', 'd'], 1) // between a and b
    expect(order(out)).toEqual(['a', 'd', 'b', 'c'])
    expect(out.find((x) => x.id === 'a')!.importance).toBe(0.9)
    expect(out.find((x) => x.id === 'd')!.importance).toBeCloseTo(0.8, 5)
  })
  it('above an item already at 100% it ties with it and goes first, without lowering anything', () => {
    const all = [t('a', 1), t('b', 0.6), t('c', 0.3)]
    const out = apply(all, 'c', ['a', 'b', 'c'], 0)
    expect(order(out)).toEqual(['c', 'a', 'b'])
    expect(out.find((x) => x.id === 'a')!.importance).toBe(1)
    expect(out.find((x) => x.id === 'c')!.importance).toBeCloseTo(1, 5)
  })
  it('three at 100% can be put in any order', () => {
    let all = [t('a', 1), t('b', 1), t('c', 1)]
    expect(order(all)).toEqual(['a', 'b', 'c']) // (alphabetical until someone drags)
    all = apply(all, 'c', ['a', 'b', 'c'], 1)
    expect(order(all)).toEqual(['a', 'c', 'b'])
    all = apply(all, 'b', ['a', 'c', 'b'], 0)
    expect(order(all)).toEqual(['b', 'a', 'c'])
  })
  it('at the bottom it ties with the last item and stays below it', () => {
    const all = [t('a', 0.9), t('b', 0.4), t('z', 0.95)]
    const out = apply(all, 'z', ['z', 'a', 'b'], 2)
    expect(order(out)).toEqual(['a', 'b', 'z'])
    expect(out.find((x) => x.id === 'z')!.importance).toBeCloseTo(0.4, 5)
  })
  it('when importance alone cannot reach the place, urgency moves too (above something very urgent, or below something not at all)', () => {
    const hot = t('hot', 0.5, { urgency: 1 }) // weight 0.7
    const calm = t('calm', 0.4, { urgency: 0.1 }) // weight 0.28
    const up = priorityDrop([hot], 0, calm, 'flow')!
    expect(up.importance).toBeGreaterThanOrEqual(0)
    const raised = [{ ...calm, importance: up.importance, urgency: up.urgency ?? calm.urgency }, hot]
    expect(sortTasks(raised, 'flow', false).map((x) => x.id)).toEqual(['calm', 'hot'])
    const down = priorityDrop([calm], 1, hot, 'flow')!
    const lowered = [{ ...hot, importance: down.importance, urgency: down.urgency ?? hot.urgency }, calm]
    expect(sortTasks(lowered, 'flow', false).map((x) => x.id)).toEqual(['calm', 'hot'])
  })
  it('works for the importance sort too', () => {
    const all = [t('a', 0.9), t('b', 0.5), t('c', 0.2)]
    const out = apply(all, 'c', ['a', 'b', 'c'], 1, 'importance')
    expect(sortTasks(out, 'importance', false).map((x) => x.id)).toEqual(['a', 'c', 'b'])
  })
})

describe('often used groups', () => {
  const task = (folderIds: string[], personIds: string[] = [], createdAt = 1, draft = false) => ({ folderIds, personIds, createdAt, draft })
  const f = (id: string, name: string) => ({ id, name, parentId: null, hue: 1, shape: 'blossom' as const, sort: 0, createdAt: 0 })
  it('counts how many items carry each group and person, and when one was last made, ignoring drafts', () => {
    const u = usageOf([task(['a'], ['p'], 5), task(['a', 'b'], [], 9), task(['a'], [], 20, true)])
    expect(u.folders.get('a')).toEqual({ count: 2, last: 9 })
    expect(u.folders.get('b')).toEqual({ count: 1, last: 9 })
    expect(u.people.get('p')).toEqual({ count: 1, last: 5 })
  })
  it('lists the most used first (then the most recent), leaving out the unused and what to skip', () => {
    const groups = [f('a', 'A'), f('b', 'B'), f('c', 'C'), f('d', 'D')]
    const u = usageOf([task(['a'], [], 1), task(['b'], [], 5), task(['b'], [], 6), task(['c'], [], 9)])
    expect(oftenUsed(groups, u.folders, new Set(), 5).map((g) => g.id)).toEqual(['b', 'c', 'a']) // (d is never used)
    expect(oftenUsed(groups, u.folders, new Set(['b']), 2).map((g) => g.id)).toEqual(['c', 'a'])
  })
  it('lets use settle ties between equally good matches, but never beats a clearly better match', () => {
    const groups = [f('x', 'Work trips'), f('y', 'Work plans'), f('z', 'Work')]
    const u = usageOf([task(['y']), task(['y']), task(['y']), task(['x'])])
    const rank = (q: string) => fuzzyRank(q, groups, (g) => g.name, 0.4, (g) => usageBonus(u.folders.get(g.id))).map((g) => g.id)
    expect(rank('work t').slice(0, 2)).toEqual(['x', 'y']) // (a better match for what was typed wins over a more used one)
    expect(rank('wor')[0]).toBe('z') // (the exact start of the shortest name still leads)
    expect(rank('work p')[0]).toBe('y')
    const equal = fuzzyRank('wo', [f('p', 'Work A'), f('q', 'Work B')], (g) => g.name, 0.4, (g) => usageBonus(usageOf([task(['q'])]).folders.get(g.id)))
    expect(equal.map((g) => g.id)).toEqual(['q', 'p']) // (equal matches: the used one first)
  })
})

describe('calendars always start on Sunday, whatever day the week begins on', () => {
  afterEach(() => setWeekBegins(0))
  it('draws the month grid from Sunday, while "this week" follows the setting', () => {
    setWeekBegins(1)
    const g = monthGrid(2026, 9)
    expect(fromISO(g[0]).getDay()).toBe(0)
    expect(startOfWeek('2026-10-07')).toBe('2026-10-05') // (a Monday start: the Monday on or before)
    expect(weekdayOrder()[0]).toBe(1)
  })
})
