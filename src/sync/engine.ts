import { clearHistory, suppressHistory } from '../state/history'
import { create } from 'zustand'
import { arrive, bloom, pop, undone } from '../audio/engine'
import { apiToken } from './auth'
import { backdropIds, backdropWire, BACKDROP_PREF, normalizeBackdrops, orphans } from '../core/backdrop'
import { DEFAULT_SETTINGS } from '../state/defaults'
import { dropFull, flushDrops, uploadPending } from './images'
import { normalizeFolder, normalizePerson, normalizeTask } from '../core/normalize'
import { alignTaskWorkspaces, announceAdded } from './share'
import { armHolds, heldTasks } from './holds'
import { dropSampleCopies, isDemoFolder, isDemoPerson, isDemoTask, seedData } from '../core/seed'
import { useStore } from '../state/store'
import { reminderPending } from '../core/tasks'
import { emptyMemory, hashOf, keyOf, localChanges, remoteToApply, tooLargeToSync, wireData, type Change, type Entity, type Kind, type SyncMemory } from './diff'

export type SyncStatus = 'off' | 'syncing' | 'idle' | 'error' | 'offline'

interface SyncState {
  status: SyncStatus
  lastAt: number | null
  error: string | null
  /** Other devices (yours or a collaborator's) open at the same moment. */
  peers: number
  /** The newest deployed build the server has told us about (the update notice compares it with this page's). */
  build: string | null
  /** How many items are too big to sync (they stay on this device, and are tried again once they are smaller). */
  tooLarge: number
}
export const useSync = create<SyncState>(() => ({ status: 'off', lastAt: null, error: null, peers: 0, build: null, tooLarge: 0 }))

const MEMORY_KEY = 'lilac-sync-v1'
const EDITS_KEY = 'lilac-sync-edits'

/** When each item was last edited on this device and not yet sent (key -> the clock, corrected for skew). It is what an edit is stamped with, so
 *  one made offline, or one that waited for a send, still ranks by when it was made, not when it got there. */
const loadEdits = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(EDITS_KEY) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}
const saveEdits = (e: Record<string, number>) => {
  try {
    if (Object.keys(e).length) localStorage.setItem(EDITS_KEY, JSON.stringify(e))
    else localStorage.removeItem(EDITS_KEY)
  } catch {
    /* blocked: edits are stamped when they are sent */
  }
}
/** True while a pulled change is being put into the store (that is not an edit made here). */
let applying = false
function noteEdits(s: ReturnType<typeof useStore.getState>, prev: ReturnType<typeof useStore.getState>) {
  const at = stampNow()
  const edits = loadEdits()
  let changed = false
  const note = (kind: Kind, now: { id: string }[], before: { id: string }[]) => {
    if (now === before) return
    const was = new Map(before.map((x) => [x.id, x]))
    for (const x of now) {
      if (was.get(x.id) === x) continue
      edits[keyOf(kind, x.id)] = at
      changed = true
    }
    const is = new Set(now.map((x) => x.id))
    for (const id of was.keys()) {
      if (is.has(id)) continue
      edits[keyOf(kind, id)] = at
      changed = true
    }
  }
  note('task', s.tasks, prev.tasks)
  note('folder', s.folders, prev.folders)
  note('person', s.people, prev.people)
  if (s.settings.backdrops !== prev.settings.backdrops) {
    edits[keyOf('pref', BACKDROP_PREF)] = at
    changed = true
  }
  if (changed) saveEdits(edits)
}

const loadMemory = (): SyncMemory => {
  try {
    const raw = localStorage.getItem(MEMORY_KEY)
    if (!raw) return emptyMemory()
    const m = { ...emptyMemory(), ...JSON.parse(raw) } as SyncMemory & { cursor?: number }
    // the first version kept one cursor, for what is now the personal workspace
    if (typeof m.cursor === 'number' && m.userId && !Object.keys(m.cursors).length) m.cursors = { [m.userId]: m.cursor }
    delete m.cursor
    return m
  } catch {
    return emptyMemory()
  }
}
const saveMemory = (m: SyncMemory) => {
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(m))
  } catch {
    /* storage full or blocked: we just re-diff next time */
  }
}

/**
 * Everything that syncs: tasks, folders and people, and the one `pref` record holding the background photo choice (so it follows the person
 * between devices; the picture itself goes up once, see images.ts). The rest of the settings and the layout stay on the device.
 * The pref is only sent once it has been chosen (or came from the server): a fresh device never overwrites a choice with its defaults.
 */
function entities(): Entity[] {
  const s = useStore.getState()
  const mk = (kind: Entity['kind'], x: { id: string; workspaceId?: string }): Entity => ({ kind, id: x.id, data: wireData(kind, x as unknown as Record<string, unknown>), ...(x.workspaceId ? { workspaceId: x.workspaceId } : {}) })
  const pref = backdropWire(s.settings.backdrops)
  const chosen = hashOf(pref) !== hashOf(backdropWire(DEFAULT_SETTINGS.backdrops)) || loadMemory().known[keyOf('pref', BACKDROP_PREF)] !== undefined
  return [
    ...s.tasks.filter((t) => !t.draft).map((t) => mk('task', t)),
    ...s.folders.map((f) => mk('folder', f)),
    ...s.people.map((p) => mk('person', p)),
    ...(chosen ? [{ kind: 'pref' as const, id: BACKDROP_PREF, data: pref }] : []),
  ]
}

/** An item whose reminders are still being set in the details panel is not sent until the panel is closed (so the server never buzzes for a half-chosen time). */
function heldKeys(): Set<string> {
  const open = useStore.getState().selectedId
  const editing = open ? useStore.getState().tasks.find((t) => t.id === open) : undefined
  // (and a task just put in a shared group waits a few seconds, so there is time to take it back: see holds.ts)
  return new Set([...(editing && reminderPending(editing) ? [keyOf('task', editing.id)] : []), ...heldTasks().map((id) => keyOf('task', id))])
}

/** This browser, as the server knows it (to tell when two are open at once). */
function deviceInfo(): { id: string; label: string } {
  let id = ''
  try {
    id = localStorage.getItem('lilac-device') ?? ''
    if (!id) {
      id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
      localStorage.setItem('lilac-device', id)
    }
  } catch {
    id = 'ephemeral-' + Math.random().toString(36).slice(2)
  }
  const ua = navigator.userAgent
  const label = /iPhone|iPad/.test(ua) ? 'iPhone / iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Browser'
  return { id, label }
}
const isVisible = () => typeof document === 'undefined' || document.visibilityState === 'visible'
/** Someone is actually here: the app is showing and is the window in front (a minimized or covered one is not "active" to the others). */
const isPresent = () => isVisible() && (typeof document === 'undefined' || document.hasFocus())
const hashes = () => new Map(entities().map((e) => [keyOf(e.kind, e.id), hashOf(e.data)]))

function normalize(c: Change) {
  if (!c.data) return null
  return c.kind === 'task' ? normalizeTask(c.data) : c.kind === 'folder' ? normalizeFolder(c.data) : normalizePerson(c.data)
}

/** Fold pulled changes into the store. Returns the stored form of each (for the hash we remember). */
function applyRemote(changes: Change[]): Map<string, unknown> {
  const stored = new Map<string, unknown>()
  if (!changes.length) return stored
  const by = (k: Kind) => changes.filter((c) => c.kind === k)
  // the background photo choice from another device (a pulled deletion of it is ignored: there is always some choice)
  const pref = by('pref').filter((c) => c.id === BACKDROP_PREF && c.data).pop()
  if (pref?.data) {
    const before = useStore.getState().settings.backdrops
    const next = normalizeBackdrops(pref.data, DEFAULT_SETTINGS.backdrops)
    stored.set(keyOf('pref', BACKDROP_PREF), backdropWire(next))
    applying = true
    useStore.setState((s) => ({ settings: { ...s.settings, backdrops: next } }))
    applying = false
    // a picture this device kept for a choice that has been replaced elsewhere is no longer wanted here
    for (const id of orphans(before, next)) void dropFull(id)
  }
  const merge = <T extends { id: string }>(list: T[], cs: Change[]): T[] => {
    if (!cs.length) return list
    const incoming = new Map(cs.map((c) => [c.id, c]))
    const have = new Set(list.map((x) => x.id))
    const out: T[] = []
    const take = (c: Change) => {
      const n = normalize(c) as T | null
      if (n) {
        stored.set(keyOf(c.kind, c.id), wireData(c.kind, n as unknown as Record<string, unknown>))
        out.push(n)
      }
    }
    for (const x of list) {
      const c = incoming.get(x.id)
      if (c) take(c)
      else out.push(x)
    }
    for (const c of cs) if (!have.has(c.id)) take(c) // new ones go on the end
    return out
  }
  applying = true
  suppressHistory(() => useStore.setState((s) => {
    const tasks = merge(s.tasks, by('task'))
    const folders = merge(s.folders, by('folder'))
    const people = merge(s.people, by('person'))
    const goneFolder = new Set(by('folder').filter((c) => !c.data).map((c) => c.id))
    return {
      tasks,
      folders,
      people,
      scope: s.scope.type === 'folder' && goneFolder.has(s.scope.id) ? { type: 'all' } : s.scope,
      selectedId: s.selectedId && !tasks.some((t) => t.id === s.selectedId) ? null : s.selectedId,
    }
  }))
  applying = false
  return stored
}

interface Reply {
  changes: Change[]
  cursors: Record<string, number>
  /** Each workspace's "something changed" counter: above your cursor means news. */
  heads: Record<string, number>
  more: boolean
  peers?: number | null
  /** The deployed build's id, when the server knows it. */
  build?: string | null
  rejected?: { kind: string; id: string; workspaceId: string }[]
  /** The workspaces this person is in now (a group that stopped being shared with them is no longer listed). */
  workspaces?: { id: string; personal: boolean }[]
  /** The server's clock, to correct this device's own when it stamps an edit. */
  now?: number
}

/** How far this device's clock is from the server's (ms): added to every stamp, so a clock that is wrong never makes a real edit lose to an older one. */
let skew = 0
/** Edits made here that have not been sent yet (or whose sending failed): they are sent again, and the app does not call itself synced while any are waiting. */
let dirty = false
const stampNow = () => Date.now() + skew

async function post(body: { cursors: Record<string, number>; changes: Change[]; device?: { id: string; label: string }; active?: boolean; light?: boolean; beat?: boolean; away?: boolean }, retried = false, keepalive = false): Promise<Reply> {
  const token = await apiToken(retried)
  if (!token) throw new SignedOut()
  const sent = Date.now()
  const res = await fetch('/api/sync', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body), keepalive })
  if (res.status === 401 && !retried) return post(body, true, keepalive) // the token may have just expired: fetch a fresh one once
  if (!res.ok) {
    const detail = (await res.json().catch(() => null)) as { error?: string; reason?: string } | null
    throw new Error(detail?.error ? `${detail.error}${detail.reason ? ` (${detail.reason})` : ''}` : res.status === 404 ? 'The sync API was not found (/api/sync returned 404)' : `Sync failed (HTTP ${res.status})`)
  }
  const out = (await res.json()) as Reply
  if (typeof out.now === 'number') skew = out.now - (sent + Date.now()) / 2 // (the middle of the round trip)
  if (out.build) useSync.setState({ build: out.build })
  return out
}
class SignedOut extends Error {
  constructor() {
    super('Signed out')
  }
}

let running: Promise<void> | null = null
let again = false

/** Push this device's changes and pull everyone else's, once (calls made while one is running coalesce). */
export function syncNow(userId: string): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      await syncOnce(userId)
    } while (again)
  })().finally(() => {
    running = null
  })
  return running
}

async function syncOnce(userId: string) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    useSync.setState({ status: 'offline' })
    return
  }
  useSync.setState({ status: 'syncing', error: null })
  dirty = false // (anything edited from here on sets it again; a failure below sets it too, so the sending is tried again)
  const device = deviceInfo()
  try {
    let mem = loadMemory()
    const returning = mem.userId === userId // not the first sync of this account on this device
    if (!returning) {
      // first time this account is used on this device
      mem = { ...emptyMemory(), userId }
      const peek = await post({ cursors: {}, changes: [], device, active: isPresent() })
      if (peek.changes.length > 0) {
        // the account already has data: the built-in samples would only be clutter on top of it
        suppressHistory(() => useStore.setState((s) => ({
          tasks: s.tasks.filter((t) => !isDemoTask(t.id)),
          folders: s.folders.filter((f) => !isDemoFolder(f.id)),
          people: s.people.filter((p) => !isDemoPerson(p.id)),
        })))
      }
    }
    for (;;) {
      // stray copies of the samples (from older versions) are removed here, on every pass, so the deletion syncs too
      const kept = dropSampleCopies(useStore.getState().tasks)
      if (kept !== useStore.getState().tasks) suppressHistory(() => useStore.setState({ tasks: kept }))
      alignTaskWorkspaces() // (a task in a shared group is in its workspace)
      const ents = entities()
      // a task whose reminders are still being set in the details panel is not sent until the panel is closed (so the server never buzzes for a half-chosen time)
      const hold = heldKeys()
      const prepared = stampNow()
      const local = localChanges(ents, mem, prepared, hold, loadEdits())
      const stamps = local.stamps
      // an item the server would refuse is kept back (it would make every sync fail, and nothing after it would ever arrive)
      const big = local.changes.filter((c) => tooLargeToSync(c.data))
      const changes = big.length ? local.changes.filter((c) => !tooLargeToSync(c.data)) : local.changes
      for (const c of big) delete stamps[keyOf(c.kind, c.id)]
      if (useSync.getState().tooLarge !== big.length) useSync.setState({ tooLarge: big.length })
      const wasKnown = new Set(Object.keys(mem.known))
      const pushed = hashes()
      const resp = await post({ cursors: mem.cursors, changes, device, active: isPresent() })
      // what was sent no longer needs its edit time kept (one edited again meanwhile, or still held, keeps it)
      const left = loadEdits()
      for (const key of Object.keys(left)) if (left[key] <= prepared && !hold.has(key)) delete left[key]
      saveEdits(left)
      const rejected = new Set((resp.rejected ?? []).map((r) => keyOf(r.kind as Kind, r.id)))
      for (const c of changes) {
        const key = keyOf(c.kind, c.id)
        // (a refused change is dropped quietly for now: there is no way to share yet, so it cannot really happen)
        if (c.data === null) delete mem.known[key]
        else mem.known[key] = pushed.get(key) ?? hashOf(c.data)
        if (c.data === null) delete mem.wsOf[key]
        else if (c.workspaceId && !rejected.has(key)) mem.wsOf[key] = c.workspaceId
        else delete mem.wsOf[key] // (back in the personal workspace)
      }
      // tasks newly added to a shared group: tell the others, if this person has asked us to
      if (returning && useStore.getState().settings.notifyShared) {
        const fresh = changes.filter((c) => c.kind === 'task' && c.data && c.workspaceId && !rejected.has(keyOf(c.kind, c.id)) && !wasKnown.has(keyOf(c.kind, c.id)))
        for (const c of fresh.slice(0, 5)) announceAdded(c.workspaceId!, c.id, String((c.data as { title?: string }).title ?? ''))
      }
      // a deletion left behind in the workspace something was moved out of is not a deletion of the thing itself
      const here = new Map<string, string | undefined>([...useStore.getState().tasks, ...useStore.getState().folders].map((x) => [x.id, x.workspaceId]))
      const incoming = resp.changes.filter((c) => !(c.data === null && here.has(c.id) && here.get(c.id) !== (c.workspaceId && c.workspaceId !== userId ? c.workspaceId : undefined)))
      const apply = remoteToApply(incoming, hashes(), pushed)
      // things another device just added: they arrive with a drop and a ripple, like something you placed yourself
      const have = new Set(useStore.getState().tasks.map((t) => t.id))
      const arrived = returning ? apply.filter((c) => c.kind === 'task' && c.data && !have.has(c.id)).map((c) => c.id) : []
      if (returning && isVisible()) soundsForRemote(apply) // (a bubble popped or checked off by someone else is heard here too)
      const stored = applyRemote(apply)
      for (const c of apply) {
        const key = keyOf(c.kind, c.id)
        if (c.data === null) delete mem.known[key]
        else mem.known[key] = hashOf(stored.get(key))
        if (c.workspaceId && c.workspaceId !== userId) mem.wsOf[key] = c.workspaceId
        stamps[key] = c.updatedAt
      }
      // a group that is no longer shared with this person (they left, or were removed) goes from this device
      if (resp.workspaces) {
        const inNow = new Set(resp.workspaces.map((w) => w.id))
        const gone = (x: { workspaceId?: string }) => !!x.workspaceId && !inNow.has(x.workspaceId)
        const st = useStore.getState()
        if ([...st.tasks, ...st.folders].some(gone)) {
          suppressHistory(() => useStore.setState((s) => ({ tasks: s.tasks.filter((x) => !gone(x)), folders: s.folders.filter((x) => !gone(x)), scope: s.scope.type === 'folder' && s.folders.some((f) => f.id === (s.scope as { id: string }).id && gone(f)) ? { type: 'all' } : s.scope })))
          for (const key of Object.keys(mem.wsOf)) if (!inNow.has(mem.wsOf[key])) { delete mem.wsOf[key]; delete mem.known[key] }
        }
      }
      mem = { ...mem, cursors: { ...mem.cursors, ...resp.cursors }, stamps }
      saveMemory(mem)
      useSync.setState({ peers: resp.peers ?? 0 })
      lastBeat = Date.now() // a full sync checks in too
      if (arrived.length && isVisible()) announceArrivals(arrived)
      if (!resp.more) break
    }
    useSync.setState({ status: 'idle', lastAt: Date.now(), error: null })
    // the sharp versions of pictures added here go up now (the items already carry their previews)
    void flushDrops()
    void uploadPending((id) => {
      const owner = useStore.getState().tasks.find((t) => t.full?.includes(id))
      // (a backdrop photo goes up once, to the person's own space)
      if (!owner && backdropIds(useStore.getState().settings.backdrops).includes(id)) return 'me'
      return owner ? owner.workspaceId ?? 'me' : null
    })
  } catch (e) {
    if (e instanceof SignedOut) {
      useSync.setState({ status: 'off', error: null })
      return
    }
    dirty = true
    useSync.setState({ status: navigator.onLine === false ? 'offline' : 'error', error: e instanceof Error ? e.message : 'Sync failed' })
  }
}

/** The sound of what someone else just did to a task we have: deleting it (the pop), checking it off, or un-checking it. */
function soundsForRemote(apply: Change[]) {
  const mine = new Map(useStore.getState().tasks.map((t) => [t.id, t]))
  let gone = false
  let done = false
  let undo = false
  for (const c of apply) {
    if (c.kind !== 'task') continue
    const t = mine.get(c.id)
    if (!t) continue
    if (c.data === null) gone = true
    else {
      const status = (c.data as { status?: string }).status
      if (status === 'done' && t.status !== 'done') done = true
      else if (status !== 'done' && t.status === 'done') undo = true
    }
  }
  if (gone) pop()
  else if (done) bloom()
  else if (undo) undone()
}

/** A drop of water for something that just arrived from another device (a few at most: a burst is one splash). */
function announceArrivals(ids: string[]) {
  arrive(0)
  for (const id of ids.slice(0, 3)) window.dispatchEvent(new CustomEvent('lilac:added', { detail: { id } }))
}

/**
 * How often to ask. A check is one small read of a counter ("has anything changed?"), so it can be frequent:
 * about once a second while another device is open at the same moment, calmly otherwise.
 */
const FAST_MS = 1000
const CALM_MS = 15_000
const HIDDEN_MS = 45_000
/** A tab that has been in the background this long stops asking until it is looked at again. */
const REST_AFTER_MS = 10 * 60_000
/** How often a device checks in (presence) and re-counts the others. */
const BEAT_MS = 15_000

let lastBeat = 0

/**
 * The cheap question: has any workspace moved past what this device has seen? Only if so is there a full sync.
 * Also checks in now and then (a beat) so other devices know this one is open.
 */
async function poll(userId: string) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    useSync.setState({ status: 'offline' })
    return
  }
  const mem = loadMemory()
  if (mem.userId !== userId) return syncNow(userId) // never synced here yet
  // edits that have not got there (a send that failed, or one still waiting): send them now, and do not report "synced" while they are only here
  if (dirty) return syncNow(userId)
  const beat = Date.now() - lastBeat > BEAT_MS
  try {
    const resp = await post({ cursors: mem.cursors, changes: [], light: true, beat, device: deviceInfo(), active: isPresent() })
    if (beat) {
      lastBeat = Date.now()
      if (typeof resp.peers === 'number') useSync.setState({ peers: resp.peers })
    }
    const news = Object.entries(resp.heads).some(([ws, head]) => head > (mem.cursors[ws] ?? 0))
    if (news) return syncNow(userId)
    // a shared group that is no longer ours (deleted, or we were removed): a full sync clears it from this device
    if (resp.workspaces) {
      const inNow = new Set(resp.workspaces.map((w) => w.id))
      const st = useStore.getState()
      if ([...st.tasks, ...st.folders].some((x) => !!x.workspaceId && !inNow.has(x.workspaceId))) return syncNow(userId)
    }
    useSync.setState({ status: 'idle', lastAt: Date.now(), error: null })
  } catch (e) {
    if (e instanceof SignedOut) return useSync.setState({ status: 'off', error: null })
    useSync.setState({ status: navigator.onLine === false ? 'offline' : 'error', error: e instanceof Error ? e.message : 'Sync failed' })
  }
}

/**
 * Keep syncing while someone is signed in: a moment after any edit, when the app comes back into view, and by
 * asking the cheap question on a timer whose pace depends on whether another device is open right now.
 */
export function startSync(userId: string): () => void {
  let edit = 0
  let loop = 0
  let stopped = false
  const soon = () => {
    window.clearTimeout(edit)
    // with another device open, send almost at once; alone there is no hurry (edits batch up)
    edit = window.setTimeout(() => void syncNow(userId), useSync.getState().peers > 0 ? 250 : 1200)
  }
  const unsub = useStore.subscribe((s, prev) => {
    const photo = s.settings.backdrops !== prev.settings.backdrops // (the background photo choice is the one setting that travels)
    if (!applying && (s.tasks !== prev.tasks || s.folders !== prev.folders || s.people !== prev.people || photo)) {
      dirty = true
      noteEdits(s, prev)
    }
    if (s.tasks !== prev.tasks || s.folders !== prev.folders || s.people !== prev.people || s.selectedId !== prev.selectedId || photo) soon()
  })
  // a tab left in the background does not keep asking forever (it would keep the database awake all day for nobody): after a while it rests,
  // and coming back into view is a full sync anyway
  let hiddenSince: number | null = null
  const tick = async (full: boolean) => {
    await (full ? syncNow(userId) : poll(userId))
    if (stopped) return
    if (isVisible()) hiddenSince = null
    else if (hiddenSince === null) hiddenSince = Date.now()
    window.clearTimeout(loop)
    if (hiddenSince !== null && Date.now() - hiddenSince > REST_AFTER_MS) return
    const fast = isVisible() && useSync.getState().peers > 0
    loop = window.setTimeout(() => void tick(false), fast ? FAST_MS : isVisible() ? CALM_MS : HIDDEN_MS)
  }
  const wake = () => {
    if (!isVisible()) return
    hiddenSince = null
    window.clearTimeout(loop)
    void tick(true)
  }
  // going to the background (minimized, switched away from): tell the server now, so the others stop seeing this device as open
  const away = () => {
    if (isPresent()) return
    const mem = loadMemory()
    if (mem.userId === userId) void post({ cursors: {}, changes: [], light: true, device: deviceInfo(), away: true }, false, true).catch(() => undefined)
  }
  // leaving: whatever has not been sent goes now (a page being closed gets a last send that outlives it; one only switched away from sends normally)
  const sendWaiting = () => {
    if (!dirty) return
    if (document.visibilityState === 'hidden') void syncNow(userId)
  }
  const flush = () => {
    if (!dirty) return
    const mem = loadMemory()
    if (mem.userId !== userId) return
    const { changes } = localChanges(entities(), mem, stampNow(), heldKeys(), loadEdits())
    const safe = changes.filter((c) => !tooLargeToSync(c.data))
    if (!safe.length) return
    // (a request that outlives the page may carry only so much)
    if (JSON.stringify(safe).length > 55_000) return void syncNow(userId)
    void post({ cursors: mem.cursors, changes: safe, device: deviceInfo() }, false, true).catch(() => undefined)
  }
  document.addEventListener('visibilitychange', wake)
  document.addEventListener('visibilitychange', sendWaiting)
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', away)
  window.addEventListener('blur', away)
  window.addEventListener('pagehide', away)
  window.addEventListener('online', wake)
  window.addEventListener('focus', wake)
  void tick(true).then(() => {
    if (!stopped) armHolds(() => void syncNow(userId))
  })
  return () => {
    stopped = true
    armHolds(null)
    unsub()
    document.removeEventListener('visibilitychange', sendWaiting)
    window.removeEventListener('pagehide', flush)
    window.clearTimeout(edit)
    window.clearTimeout(loop)
    document.removeEventListener('visibilitychange', wake)
    document.removeEventListener('visibilitychange', away)
    window.removeEventListener('blur', away)
    window.removeEventListener('pagehide', away)
    window.removeEventListener('online', wake)
    window.removeEventListener('focus', wake)
  }
}

/** On sign-out the account's data leaves this device, and the app goes back to its sample data. */
export function forgetAccountData() {
  try {
    localStorage.removeItem(MEMORY_KEY)
    localStorage.removeItem(EDITS_KEY)
  } catch {
    /* ignore */
  }
  const seed = seedData()
  suppressHistory(() => useStore.setState(() => ({ tasks: seed.tasks, folders: seed.folders, people: seed.people, scope: { type: 'all' }, selectedId: null })))
  clearHistory()
  useSync.setState({ status: 'off', lastAt: null, error: null, peers: 0 })
}
