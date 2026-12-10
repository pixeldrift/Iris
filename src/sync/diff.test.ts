import { describe, expect, it } from 'vitest'
import { emptyMemory, hashOf, keyOf, localChanges, MAX_ITEM_BYTES, remoteToApply, tooLargeToSync, wireData, type Entity } from './diff'
import { normalizeTask } from '../core/normalize'

const task = (id: string, title: string): Entity => ({ kind: 'task', id, data: { id, title } })

describe('localChanges', () => {
  it('pushes everything the first time', () => {
    const { changes } = localChanges([task('a', 'A'), task('b', 'B')], emptyMemory(), 100)
    expect(changes.map((c) => c.id)).toEqual(['a', 'b'])
    expect(changes.every((c) => c.updatedAt === 100)).toBe(true)
  })

  it('pushes only what changed, and tombstones what disappeared', () => {
    const mem = { ...emptyMemory(), known: { [keyOf('task', 'a')]: hashOf({ id: 'a', title: 'A' }), [keyOf('task', 'b')]: hashOf({ id: 'b', title: 'B' }), [keyOf('task', 'gone')]: 'x' } }
    const { changes, stamps } = localChanges([task('a', 'A'), task('b', 'B edited')], mem, 200)
    expect(changes.map((c) => [c.id, c.data === null])).toEqual([
      ['b', false],
      ['gone', true],
    ])
    expect(stamps[keyOf('task', 'b')]).toBe(200)
    expect(stamps[keyOf('task', 'a')]).toBeUndefined()
  })

  it('stamps an edit with when it was made, not when it was sent', () => {
    const mem = { ...emptyMemory(), known: { [keyOf('task', 'a')]: hashOf({ id: 'a', title: 'A' }), [keyOf('task', 'gone')]: 'x' } }
    const edits = { [keyOf('task', 'a')]: 120, [keyOf('task', 'gone')]: 130 }
    const { changes } = localChanges([task('a', 'A edited'), task('new', 'N')], mem, 500, new Set(), edits)
    expect(changes.map((c) => [c.id, c.updatedAt])).toEqual([['a', 120], ['new', 500], ['gone', 130]])
    // (an edit time from the future is never used)
    expect(localChanges([task('a', 'A edited')], mem, 100, new Set(), edits).changes[0].updatedAt).toBe(100)
  })

  it('holds back a task that is still being edited (and does not mistake it for a deletion)', () => {
    const mem = { ...emptyMemory(), known: { [keyOf('task', 'a')]: hashOf({ id: 'a', title: 'A' }), [keyOf('task', 'b')]: hashOf({ id: 'b', title: 'B' }) } }
    const { changes } = localChanges([task('a', 'A edited'), task('b', 'B edited')], mem, 5, new Set([keyOf('task', 'a')]))
    expect(changes.map((c) => c.id)).toEqual(['b'])
    expect(localChanges([task('a', 'A edited')], mem, 6, new Set([keyOf('task', 'a')])).changes.filter((c) => c.id === 'a')).toEqual([])
  })

  it('has nothing to say when nothing changed', () => {
    const mem = { ...emptyMemory(), known: { [keyOf('task', 'a')]: hashOf({ id: 'a', title: 'A' }) } }
    expect(localChanges([task('a', 'A')], mem, 1).changes).toEqual([])
  })
})

describe('remoteToApply', () => {
  it('skips entities edited here while the request was in flight', () => {
    const remote = [
      { kind: 'task' as const, id: 'a', data: { id: 'a' }, updatedAt: 5 },
      { kind: 'task' as const, id: 'b', data: { id: 'b' }, updatedAt: 5 },
    ]
    const pushed = new Map([['task:a', 'h1'], ['task:b', 'h2']])
    const current = new Map([['task:a', 'h1'], ['task:b', 'EDITED']])
    expect(remoteToApply(remote, current, pushed).map((c) => c.id)).toEqual(['a'])
  })
  it('applies new entities this device has never had', () => {
    const remote = [{ kind: 'task' as const, id: 'n', data: { id: 'n' }, updatedAt: 5 }]
    expect(remoteToApply(remote, new Map(), new Map())).toHaveLength(1)
  })
})

describe('workspaces', () => {
  it('sends the workspace along, including for a deletion', () => {
    const shared: Entity = { kind: 'task', id: 's', data: { id: 's', title: 'S' }, workspaceId: 'team' }
    expect(localChanges([shared], emptyMemory(), 5).changes[0].workspaceId).toBe('team')
    const mem = { ...emptyMemory(), known: { [keyOf('task', 's')]: 'x' }, wsOf: { [keyOf('task', 's')]: 'team' } }
    expect(localChanges([], mem, 6).changes).toEqual([{ kind: 'task', id: 's', data: null, updatedAt: 6, workspaceId: 'team' }])
  })

  it('a move between workspaces is a deletion in the old one and a new entity in the other', () => {
    const k = keyOf('task', 'm')
    const mem = { ...emptyMemory(), known: { [k]: 'old' }, wsOf: {} } // it was in the personal workspace
    const moved: Entity = { kind: 'task', id: 'm', data: { id: 'm', title: 'M', workspaceId: 'team' }, workspaceId: 'team' }
    expect(localChanges([moved], mem, 7).changes).toEqual([
      { kind: 'task', id: 'm', data: null, updatedAt: 7 },
      { kind: 'task', id: 'm', data: moved.data, updatedAt: 7, workspaceId: 'team' },
    ])
    // and back to the personal workspace
    const back = { ...emptyMemory(), known: { [k]: 'old' }, wsOf: { [k]: 'team' } }
    const home: Entity = { kind: 'task', id: 'm', data: { id: 'm', title: 'M' } }
    expect(localChanges([home], back, 8).changes).toEqual([
      { kind: 'task', id: 'm', data: null, updatedAt: 8, workspaceId: 'team' },
      { kind: 'task', id: 'm', data: home.data, updatedAt: 8 },
    ])
  })
})

describe('pictures and the size an item may be', () => {
  it('a task sends its pictures once (the cover is put back on arrival), and an oversized item is recognised', () => {
    const t = { id: 't', images: ['data:a', 'data:b'], image: 'data:a', title: 'x' }
    const w = wireData('task', t)
    expect(w).not.toHaveProperty('image')
    expect(w.images).toEqual(['data:a', 'data:b'])
    expect(normalizeTask(w).image).toBe('data:a')
    expect(wireData('task', { id: 'u', title: 'no pictures' })).toEqual({ id: 'u', title: 'no pictures' })
    expect(tooLargeToSync({ id: 'big', images: ['x'.repeat(MAX_ITEM_BYTES)] })).toBe(true)
    expect(tooLargeToSync({ id: 'ok', images: ['x'.repeat(40_000)] })).toBe(false)
    expect(tooLargeToSync(null)).toBe(false)
  })
})
