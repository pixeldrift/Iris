import { describe, expect, it } from 'vitest'
import { seedData } from '../core/seed'
import type { Folder, Scope, Task } from '../core/types'
import { buildContent } from './content'

const base = seedData().tasks[0]
const task = (id: string, folderIds: string[]): Task => ({ ...base, id, title: id, folderIds, status: 'todo', draft: false, personIds: [] }) as Task
const folder = (id: string, parentId: string | null = null): Folder => ({ id, name: id, parentId, hue: 10, shape: 'blossom', sort: 0, createdAt: 0 })
const empty = { clusters: {}, tasks: {} }

describe('groups with nothing in them in Space', () => {
  const folders = [folder('a'), folder('b'), folder('c', 'b'), folder('d', 'a')]
  const tasks = [task('t1', ['a'])]
  const ids = (showEmpty: boolean, scope?: Scope, visible = tasks) =>
    buildContent(visible, tasks, folders, empty, undefined, scope, showEmpty)
      .clusters.map((c) => c.id)
      .sort()
  it('are left out unless asked for (only groups with something in them, and the groups above them)', () => {
    expect(ids(false)).toEqual(['a'])
    expect(ids(false, { type: 'all' })).toEqual(['a'])
  })
  it('are all drawn when asked, with everything in view', () => {
    expect(ids(true)).toEqual(['a', 'b', 'c', 'd'])
    expect(ids(true, { type: 'all' })).toEqual(['a', 'b', 'c', 'd'])
  })
  it('are only the ones inside the group being looked at, when one is chosen', () => {
    expect(ids(true, { type: 'folder', id: 'b' }, [])).toEqual(['b', 'c']) // (the view only passes the tasks in that group)
    expect(ids(true, { type: 'folder', id: 'a' })).toEqual(['a', 'd'])
  })
  it('are not drawn under any other filter: what is empty is just what the filter left out', () => {
    expect(ids(true, { type: 'person', id: 'x' }, [])).toEqual([])
    expect(ids(true, { type: 'inbox' }, tasks)).toEqual(['a'])
  })
})
