import { afterEach, describe, expect, it } from 'vitest'
import { setWeekBegins } from './dates'
import { describeGoal, goalProgress, goalStreak, goalText, goalUrgency, periodOf } from './goal'
import { reminderMoot } from './reminders'
import { describeRecurrence, isDoneNow, nextOccurrence, taskOnDate } from './recurrence'
import { dueInfo } from './rowModel'
import type { Task } from './types'

const make = (freq: 'daily' | 'weekly' | 'monthly', goal: number, log: string[]): Task =>
  ({ id: 'g', title: 'Work out', kind: 'task', status: 'todo', log, repeat: { freq, interval: 1, goal, from: '2026-11-01' }, createdAt: 0, folderIds: [], personIds: [], items: [] }) as unknown as Task

afterEach(() => setWeekBegins(0))

describe('goals: so many times in a day, week or month', () => {
  it('counts the times in the current period, a date more than once if done twice', () => {
    // Wed 2026-12-09; the week is Sun 6 to Sat 12
    const t = make('weekly', 3, ['2026-12-05', '2026-12-06', '2026-12-08'])
    expect(goalProgress(t, '2026-12-09')).toMatchObject({ done: 2, goal: 3, met: false })
    expect(goalText(goalProgress(t, '2026-12-09')!)).toBe('Weekly')
    const twice = make('daily', 2, ['2026-12-09', '2026-12-09'])
    expect(goalProgress(twice, '2026-12-09')!.met).toBe(true)
    expect(isDoneNow(twice, '2026-12-09')).toBe(true)
    expect(isDoneNow(twice, '2026-12-10')).toBe(false)
  })
  it('follows the day a week begins on', () => {
    expect(periodOf('weekly', '2026-12-09')).toEqual({ from: '2026-12-06', to: '2026-12-12' })
    setWeekBegins(1)
    expect(periodOf('weekly', '2026-12-09')).toEqual({ from: '2026-12-07', to: '2026-12-13' })
    // Sunday the 6th belongs to the week before when weeks begin on Monday
    expect(periodOf('weekly', '2026-12-06')).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    const t = make('weekly', 2, ['2026-12-06', '2026-12-07'])
    expect(goalProgress(t, '2026-12-09')!.done).toBe(1)
  })
  it('monthly runs from the first to the last day', () => {
    expect(periodOf('monthly', '2026-12-09')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(goalProgress(make('monthly', 1, ['2026-12-02']), '2026-12-30')!.met).toBe(true)
  })
  it('is on no particular day, and is never late', () => {
    const t = make('weekly', 3, [])
    expect(taskOnDate(t, '2026-12-09')).toBe(false)
    expect(nextOccurrence(t.repeat!, '2026-12-09')).toBeNull()
    expect(dueInfo(t, '2026-12-09')).toMatchObject({ text: 'Weekly', tone: 'later' })
  })
  it('counts weeks in a row in which the goal was met', () => {
    const t = make('weekly', 2, ['2026-11-15', '2026-11-16', '2026-11-22', '2026-11-23', '2026-11-29', '2026-12-01'])
    // weeks of Nov 15, 22 and 29 are met; this week (from Dec 6) has none yet and does not break the run
    expect(goalStreak(t, '2026-12-09')).toBe(3)
    expect(goalStreak(make('weekly', 2, ['2026-11-15']), '2026-12-09')).toBe(0)
  })
  it('is described in words', () => {
    expect(describeGoal(1, 'monthly')).toBe('Once a month')
    expect(describeGoal(2, 'daily')).toBe('Twice a day')
    expect(describeRecurrence(make('weekly', 3, []).repeat!)).toBe('3 times a week')
  })
  it('a task can start its own week or month, and a goal gets more pressing as the period runs out', () => {
    expect(periodOf('weekly', '2026-12-09', 1)).toEqual({ from: '2026-12-07', to: '2026-12-13' })
    expect(periodOf('monthly', '2026-12-09', 15)).toEqual({ from: '2026-11-15', to: '2026-12-14' })
    const t = make('weekly', 3, [])
    expect(goalUrgency(t, '2026-12-06')).toBeLessThan(goalUrgency(t, '2026-12-09'))
    expect(goalUrgency(t, '2026-12-09')).toBeLessThan(goalUrgency(t, '2026-12-12'))
    expect(goalUrgency(make('weekly', 3, ['2026-12-07', '2026-12-08', '2026-12-09']), '2026-12-12')).toBe(0)
  })
  it('a reminder for a repeat already ticked off that day stays quiet', () => {
    const at = new Date(2026, 11, 9, 9, 0).getTime()
    const t = make('daily', 1, [])
    t.repeat = { freq: 'daily', interval: 1, from: '2026-11-01' }
    expect(reminderMoot(t, at)).toBe(false)
    expect(reminderMoot({ ...t, log: ['2026-12-09'] }, at)).toBe(true)
  })
})
