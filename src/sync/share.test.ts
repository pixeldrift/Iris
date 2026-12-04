import { beforeEach, describe, expect, it } from 'vitest'
import type { Folder, Task } from '../core/types'
import { useStore } from '../state/store'
import { alignTaskWorkspaces, useShare, type ShareInfo } from './share'

const folder = (id: string, workspaceId?: string): Folder => ({ id, name: id, parentId: null, hue: 200, ...(workspaceId ? { workspaceId } : {}) }) as Folder
const task = (id: string, folderIds: string[], workspaceId?: string): Task => ({ id, title: id, folderIds, personIds: [], items: [], log: [], draft: false, ...(workspaceId ? { workspaceId } : {}) }) as unknown as Task
const share = (workspaceId: string, rootFolderId: string): ShareInfo => ({ workspaceId, name: 'Trip', rootFolderId, rootTaskId: null, role: 'editor', status: 'active', canCopy: false, members: [], pending: 0 })

beforeEach(() => {
  useStore.setState({ folders: [], tasks: [] })
  useShare.setState({ loaded: true, me: 'bob', shares: [], invites: [], news: [] })
})

describe('what happens to a group when the person stops being in its workspace', () => {
  it('a group and its tasks in a workspace they were removed from are not turned into their own: they stay marked, so the sync takes them away', () => {
    // (Bob was removed: the share list no longer has the workspace, but his device still holds the group until the next sync clears it)
    useStore.setState({ folders: [folder('round', 'ws1')], tasks: [task('t1', ['round'], 'ws1')] })
    alignTaskWorkspaces()
    expect(useStore.getState().folders[0].workspaceId).toBe('ws1')
    expect(useStore.getState().tasks[0].workspaceId).toBe('ws1')
  })

  it('a task taken out of a shared group they are still in does come back to their own space', () => {
    useShare.setState({ shares: [share('ws1', 'round')] })
    useStore.setState({ folders: [folder('round', 'ws1')], tasks: [task('t1', [], 'ws1')] })
    alignTaskWorkspaces()
    expect(useStore.getState().tasks[0].workspaceId).toBeUndefined()
  })

  it('a task put in a shared group they are in joins its workspace', () => {
    useShare.setState({ shares: [share('ws1', 'round')] })
    useStore.setState({ folders: [folder('round', 'ws1')], tasks: [task('t1', ['round'])] })
    alignTaskWorkspaces()
    expect(useStore.getState().tasks[0].workspaceId).toBe('ws1')
  })
})
