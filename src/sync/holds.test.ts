import { afterEach, describe, expect, it, vi } from 'vitest'
import { armHolds, heldTasks, holdTask, releaseTask } from './holds'
import { namesOf } from './share'

describe('holding a task back a few seconds', () => {
  afterEach(() => {
    armHolds(null)
    vi.useRealTimers()
  })
  it('holds until the time is up, can be let go early, and says when it ends', () => {
    vi.useFakeTimers()
    const end = vi.fn()
    armHolds(end)
    holdTask('a', 1000)
    holdTask('b', 1000)
    expect(heldTasks().sort()).toEqual(['a', 'b'])
    releaseTask('a')
    expect(heldTasks()).toEqual(['b'])
    vi.advanceTimersByTime(1200)
    expect(heldTasks()).toEqual([])
    expect(end).toHaveBeenCalled()
  })
})

describe('naming who it is shared with', () => {
  it('reads as a sentence', () => {
    expect(namesOf(['Sam'])).toBe('Sam')
    expect(namesOf(['Sam', 'Alex'])).toBe('Sam and Alex')
    expect(namesOf(['Sam', 'Alex', 'Jo'])).toBe('Sam, Alex and 1 other')
    expect(namesOf(['Sam', 'Alex', 'Jo', 'Kim'])).toBe('Sam, Alex and 2 others')
  })
})
