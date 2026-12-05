import { describe, expect, it } from 'vitest'
import { backfill, bestDayAndWeek, emptyCounters, evaluate, levelFor, longestStreak, noteOpen, observe, ordinary, secrets, streakNow, ACHIEVEMENTS, withBests, type Counters, type Snapshot, type Watched } from './achievements'
import type { Folder, Person, Task } from './types'
import { seedData } from './seed'

const base = seedData().tasks[0]
const task = (id: string, over: Partial<Task> = {}): Task => ({ ...base, id, title: id, status: 'todo', completedAt: null, draft: false, log: [], items: [], folderIds: [], personIds: [], day: null, due: null, dueTime: null, importance: 0.5, createdAt: Date.UTC(2026, 0, 1), repeat: null, progress: 0, ...over }) as Task
const folder = (id: string, over: Partial<Folder> = {}): Folder => ({ id, name: id, parentId: null, hue: 10, shape: 'blossom', sort: 0, createdAt: 0, ...over })
const person = (id: string, over: Partial<Person> = {}): Person => ({ id, name: id, phone: '', email: '', address: '', notes: '', hue: 1, favorite: false, createdAt: 0, ...over }) as Person
const w = (tasks: Task[] = [], folders: Folder[] = [], people: Person[] = [], popGames = 0): Watched => ({ tasks, folders, people, popGames })
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime()
const done = (t: Task, now: number): Task => ({ ...t, status: 'done', completedAt: now })

describe('the achievement list', () => {
  it('has forty-eight ordinary achievements, four groups of twelve, and ten secrets, each once', () => {
    expect(ordinary).toHaveLength(48)
    expect(secrets).toHaveLength(10)
    for (const g of ['First steps', 'Exploring', 'Doing', 'Rhythm'] as const) expect(ordinary.filter((t) => t.group === g)).toHaveLength(12)
    expect(new Set(ACHIEVEMENTS.map((t) => t.id)).size).toBe(58)
  })
  it('has a name, a way to earn it and a line for every achievement', () => {
    for (const t of ACHIEVEMENTS) {
      expect(t.name.length).toBeGreaterThan(2)
      expect(t.how.length).toBeGreaterThan(5)
      expect(t.line.length).toBeGreaterThan(5)
    }
  })
})

describe('streaks and bests', () => {
  const rec = { '2026-03-01': 2, '2026-03-02': 1, '2026-03-03': 4, '2026-03-05': 1, '2026-03-06': 1, '2026-03-07': 1, '2026-03-08': 1 }
  it('count every day the same and carry through weekends', () => {
    expect(longestStreak(rec)).toBe(4)
    expect(longestStreak({ ...rec, '2026-03-04': 1 })).toBe(8)
  })
  it('a streak is still alive when today has nothing yet', () => {
    expect(streakNow(rec, '2026-03-09')).toBe(4)
    expect(streakNow(rec, '2026-03-10')).toBe(0)
    expect(streakNow({ ...rec, '2026-03-09': 1 }, '2026-03-09')).toBe(5)
  })
  it('finds the best day and the best seven days', () => {
    const b = bestDayAndWeek(rec)
    expect(b.day).toEqual({ date: '2026-03-03', n: 4 })
    expect(b.week!.n).toBe(10)
  })
})

describe('noticing what happens', () => {
  const now = at(2026, 3, 10, 14, 5)
  it('counts a new task, but never the sample data', () => {
    const demo = task('demo-x')
    const c = observe(w([]), w([demo, task('mine')]), emptyCounters(), now)
    expect(c.created).toBe(1)
    expect(observe(w([task('a')]), w([task('a'), { ...task('b'), draft: true }]), emptyCounters(), now).created).toBe(0) // (a draft is not made yet)
  })
  it('notices a list, ticking an entry, a picture, a group, a tag, a person, a reminder, a date and a repeat', () => {
    let c = emptyCounters()
    const a = task('a')
    c = observe(w([]), w([{ ...a, kind: 'list' }]), c, now)
    expect(c.listCreated).toBe(true)
    c = observe(w([{ ...a, kind: 'list', items: [{ id: 'i', text: 'x', done: false }] }]), w([{ ...a, kind: 'list', items: [{ id: 'i', text: 'x', done: true }] }]), c, now)
    expect(c.entryTicked).toBe(true)
    c = observe(w([a]), w([{ ...a, image: 'data:x', folderIds: ['g'], remindAt: 5, day: '2026-03-11', repeat: { freq: 'daily', interval: 1, from: '2026-03-10' } as never, assigneeIds: ['u'] }], [folder('g')], [person('p')]), c, now)
    expect(c).toMatchObject({ pictured: true, tagged: true, groupMade: true, personAdded: true, reminderSet: true, dated: true, repeated: true, assigned: true })
  })
  it('counts finishing a task, and unticking it the same day takes it back', () => {
    const t = task('t')
    let c = observe(w([t]), w([done(t, now)]), emptyCounters(), now)
    expect(c.finished).toBe(1)
    expect(c.doneByDay['2026-03-10']).toBe(1)
    expect(c.points).toBeGreaterThanOrEqual(5)
    c = observe(w([done(t, now)]), w([{ ...t, status: 'todo', completedAt: null }]), c, now)
    expect(c.finished).toBe(0)
    expect(c.doneByDay['2026-03-10']).toBe(0)
  })
  it('counts each tick of a repeating task', () => {
    const r = task('r', { repeat: { freq: 'daily', interval: 1, from: '2026-03-01' } as never })
    const c = observe(w([r]), w([{ ...r, log: ['2026-03-10'] }]), emptyCounters(), now)
    expect(c.finished).toBe(1)
  })
  it('finds the secrets in the moment: night owl, early bird, just in time, fine wine, closer, flurry', () => {
    const t = task('t', { createdAt: now - 400 * 86_400_000 })
    expect(observe(w([t]), w([done(t, 0)]), emptyCounters(), at(2026, 3, 10, 2, 30)).moonlit).toBe(true)
    expect(observe(w([t]), w([done(t, 0)]), emptyCounters(), at(2026, 3, 10, 5, 30)).earlyBird).toBe(true)
    // the two never overlap: every hour is one, the other or neither
    for (let h = 0; h < 24; h++) {
      const r = observe(w([t]), w([done(t, 0)]), emptyCounters(), at(2026, 3, 10, h, 30))
      expect(r.moonlit && r.earlyBird).toBe(false)
      expect(r.moonlit).toBe(h < 4)
      expect(r.earlyBird).toBe(h >= 4 && h < 6)
    }
    expect(observe(w([t]), w([done(t, 0)]), emptyCounters(), at(2026, 3, 10, 12, 0))).toMatchObject({ moonlit: false, earlyBird: false, fineWine: true, closer: true })
    const due = task('d', { due: '2026-03-10', dueTime: '15:00' })
    expect(observe(w([due]), w([done(due, 0)]), emptyCounters(), at(2026, 3, 10, 14, 30)).justInTime).toBe(true)
    expect(observe(w([due]), w([done(due, 0)]), emptyCounters(), at(2026, 3, 10, 12, 0)).justInTime).toBe(false)
    const ten = Array.from({ length: 10 }, (_, i) => task(`f${i}`))
    let c = emptyCounters()
    let prev = w(ten)
    ten.forEach((_, i) => {
      const next = w(ten.map((y, j) => (j <= i ? done(y, 0) : y)))
      c = observe(prev, next, c, at(2026, 3, 10, 9, i))
      prev = next
    })
    expect(c.flurry).toBe(true)
  })
  it('make a wish: anything done at 11:11, am or pm', () => {
    const a = task('a')
    expect(observe(w([a]), w([{ ...a, title: 'new' }]), emptyCounters(), at(2026, 3, 10, 11, 11)).makeAWish).toBe(true)
    expect(observe(w([a]), w([{ ...a, title: 'new' }]), emptyCounters(), at(2026, 3, 10, 23, 11)).makeAWish).toBe(true)
    expect(observe(w([a]), w([{ ...a, title: 'new' }]), emptyCounters(), at(2026, 3, 10, 11, 12)).makeAWish).toBe(false)
    expect(observe(w([a]), w([a]), emptyCounters(), at(2026, 3, 10, 11, 11)).makeAWish).toBe(false) // (nothing was done)
  })
  it('happy birthday needs the birthday to have been there for a fortnight', () => {
    const me = (birthday: string) => person('me-1', { isMe: true, birthday })
    const day = at(2026, 3, 10)
    let c = observe(w([], [], [me('1990-03-10')]), w([], [], [me('1990-03-10')]), emptyCounters(), day - 20 * 86_400_000) // (first seen 20 days before)
    c = observe(w([], [], [me('1990-03-10')]), w([task('x')], [], [me('1990-03-10')]), c, day)
    expect(c.happyBirthday).toBe(true)
    const fresh = observe(w([], [], [me('1990-03-10')]), w([task('x')], [], [me('1990-03-10')]), emptyCounters(), day) // (just set today)
    expect(fresh.happyBirthday).toBe(false)
  })
  it('welcome back: a return after a week away, then finishing something that day', () => {
    let c = noteOpen(emptyCounters(), at(2026, 3, 1))
    c = noteOpen(c, at(2026, 3, 10))
    expect(c.returnDay).toBe('2026-03-10')
    const t = task('t')
    expect(observe(w([t]), w([done(t, 0)]), c, at(2026, 3, 10, 16)).welcomeBack).toBe(true)
    expect(observe(w([t]), w([done(t, 0)]), noteOpen(emptyCounters(), at(2026, 3, 9)), at(2026, 3, 10, 16)).welcomeBack).toBe(false)
  })
  it('counts opens in a day and the days the app was opened', () => {
    let c = emptyCounters()
    for (let i = 0; i < 3; i++) c = noteOpen(c, at(2026, 3, 10, 8 + i))
    expect(c.opens).toEqual({ day: '2026-03-10', n: 3 })
    expect(c.days).toEqual(['2026-03-10'])
  })
  it('nesting, and three levels of it, in a checklist or in groups', () => {
    const a = task('a', { kind: 'list', items: [{ id: '1', text: 'x', done: false }] })
    const nested = { ...a, items: [{ id: '1', text: 'x', done: false }, { id: '2', text: 'y', done: false, depth: 1 }] }
    expect(observe(w([a]), w([nested]), emptyCounters(), 1).nested).toBe(true)
    const deep = { ...a, items: [...nested.items, { id: '3', text: 'z', done: false, depth: 2 }] }
    expect(observe(w([nested]), w([deep]), emptyCounters(), 1).matryoshka).toBe(true)
    const groups = [folder('a'), folder('b', { parentId: 'a' }), folder('c', { parentId: 'b' })]
    expect(observe(w([], [folder('a')]), w([], groups), emptyCounters(), 1).matryoshka).toBe(true)
  })
  it('the overdue list emptying is a clean sweep', () => {
    const late = task('l', { due: '2020-01-01' })
    expect(observe(w([late]), w([done(late, 1)]), emptyCounters(), now).cleanSweep).toBe(true)
  })
})

describe('achievements and levels', () => {
  const snap = (c: Partial<Counters>, tasks: Task[] = [], folders: Folder[] = []): Snapshot => ({ tasks, folders, people: [], counters: { ...emptyCounters(), ...c }, today: '2026-03-10', now: at(2026, 3, 10) })
  it('are earned from the counters, with progress where it makes sense', () => {
    const r = evaluate(snap({ finished: 10, created: 1, longestStreak: 7, bestDay: 3 }))
    expect(r.get('hello-pond')!.done).toBe(true)
    expect(r.get('tick')!.done).toBe(true)
    expect(r.get('ten-down')!.done).toBe(true)
    expect(r.get('one-hundred')).toEqual({ done: false, progress: [10, 100] })
    expect(r.get('seven-in-a-row')!.done).toBe(true)
    expect(r.get('fortnight')!.progress).toEqual([7, 14])
    expect(r.get('big-day')!.progress).toEqual([3, 5])
  })
  it('bouquet and rainbow read the person’s own groups', () => {
    const shapes = ['blossom', 'daisy', 'rose', 'lily', 'iris', 'tulip'] as const
    const groups = shapes.map((s, i) => folder(`g${i}`, { shape: s, hue: i * 60 }))
    const r = evaluate(snap({}, [], groups))
    expect(r.get('bouquet')!.done).toBe(true)
    expect(r.get('rainbow')!.done).toBe(true)
    expect(evaluate(snap({}, [], groups.slice(0, 3))).get('bouquet')!.progress).toEqual([3, 6])
  })
  it('explorer needs every view, and a task opened from every view that has tasks', () => {
    const views = ['pond', 'list', 'board', 'priority', 'gravity', 'calendar', 'timeline', 'overview', 'spatial']
    expect(evaluate(snap({ viewsOpened: views })).get('explorer')!.done).toBe(false)
    expect(evaluate(snap({ viewsOpened: views, viewsWithTask: views.filter((v) => v !== 'overview') })).get('explorer')!.done).toBe(true)
  })
  it('planned ahead needs something planned for each of the next seven days', () => {
    const tasks = Array.from({ length: 7 }, (_, i) => task(`p${i}`, { day: `2026-03-${10 + i}` }))
    expect(evaluate(snap({}, tasks)).get('planned-ahead')!.done).toBe(true)
    expect(evaluate(snap({}, tasks.slice(1))).get('planned-ahead')!.progress).toEqual([6, 7])
  })
  it('habit forming: a repeating task with a record that spans two weeks and is recent', () => {
    const habit = task('h', { repeat: { freq: 'daily', interval: 1, from: '2026-02-20' } as never, log: ['2026-02-20', '2026-03-01', '2026-03-09'] })
    expect(evaluate(snap({}, [habit])).get('habit-forming')!.done).toBe(true)
    expect(evaluate(snap({}, [{ ...habit, log: ['2026-03-08', '2026-03-09'] }])).get('habit-forming')!.done).toBe(false)
  })
  it('bests only go up', () => {
    const c = withBests({ ...emptyCounters(), bestDay: 9, doneByDay: { '2026-03-01': 2 } }, '2026-03-10')
    expect(c.bestDay).toBe(9)
    expect(withBests({ ...emptyCounters(), doneByDay: { '2026-03-01': 2, '2026-03-02': 1 } }, '2026-03-10').longestStreak).toBe(2)
  })
  it('levels start at 0, 100, 250, 500…', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, at: 0, next: 100 })
    expect(levelFor(99).level).toBe(1)
    expect(levelFor(100).level).toBe(2)
    expect(levelFor(412)).toMatchObject({ level: 3, at: 250, next: 500, into: 162 })
    expect(levelFor(1_000_000).level).toBeGreaterThan(5)
  })
})

describe('counting what was done before achievements', () => {
  const w = (tasks: Task[]): Watched => ({ tasks, folders: [], people: [], popGames: 0 })
  const noon = (d: number) => new Date(2026, 2, d, 12).getTime()
  it('has nothing to count until there is something of theirs, and ignores the sample data', () => {
    expect(backfill(w([]), emptyCounters())).toBeNull()
    expect(backfill(w(seedData().tasks), emptyCounters())).toBeNull()
  })
  it('awards the first task and the first finished one, a streak, and points, and never lowers what was counted', () => {
    const tasks = [1, 2, 3].map((d) => task(`t${d}`, { status: 'done', completedAt: noon(d) }))
    const c = backfill(w(tasks), { ...emptyCounters(), created: 9 })!
    expect(c.backfilled).toBe(true)
    expect(c.created).toBe(9)
    expect(c.finished).toBe(3)
    expect(c.points).toBe(15)
    const done = new Set([...evaluate({ tasks, folders: [], people: [], counters: withBests(c, '2026-03-04'), today: '2026-03-04', now: noon(4) })].filter(([, r]) => r.done).map(([id]) => id))
    expect(done.has('hello-pond')).toBe(true)
    expect(done.has('tick')).toBe(true)
    expect(done.has('seven-in-a-row')).toBe(false)
  })
})
