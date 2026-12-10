// The pure half of sync: working out what changed on this device, and what a pull should do.
// No network, no store, no DOM, so it is easy to test (and to port to the Swift app).

export type Kind = 'task' | 'folder' | 'person' | 'pref'

/** What the server accepts for one item (it refuses the whole request for a larger one). */
export const MAX_ITEM_BYTES = 64 * 1024

/**
 * An item as it travels. A task keeps its first picture twice on the device (`image` is the cover, `images[0]` the same picture),
 * which would double its weight on the wire, so only `images` goes; the cover is put back on arrival (see normalizeTask).
 */
export function wireData(kind: Kind, data: Record<string, unknown>): Record<string, unknown> {
  if (kind !== 'task' || !Array.isArray(data.images) || !data.images.length || data.image === undefined) return data
  const { image: _cover, ...rest } = data
  return rest
}

/** Too big for the server to take, so it must not be sent (one such item would make every sync fail). */
export const tooLargeToSync = (data: Record<string, unknown> | null) => !!data && JSON.stringify(data).length > MAX_ITEM_BYTES

export interface Change {
  kind: Kind
  id: string
  data: Record<string, unknown> | null
  updatedAt: number
  /** Which workspace it lives in (absent = the signed-in person's personal one). */
  workspaceId?: string
}

/** What this device last agreed on with the server. Persisted between visits. */
export interface SyncMemory {
  userId: string | null
  /** workspace id -> the highest server seq seen there (the personal workspace's id is the user id) */
  cursors: Record<string, number>
  /** key -> workspace, only for entities outside the personal workspace (so a deletion knows where to go) */
  wsOf: Record<string, string>
  /** key -> hash of the entity as the server last had it */
  known: Record<string, string>
  /** key -> the clock (ms) of the last change this device knows of */
  stamps: Record<string, number>
}

export const emptyMemory = (): SyncMemory => ({ userId: null, cursors: {}, wsOf: {}, known: {}, stamps: {} })

export const keyOf = (kind: Kind, id: string) => `${kind}:${id}`

/** A short, stable fingerprint of an entity's JSON (FNV-1a). Enough to notice "this changed". */
export function hashOf(data: unknown): string {
  const s = JSON.stringify(data)
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36) + s.length.toString(36)
}

export interface Entity {
  kind: Kind
  id: string
  data: Record<string, unknown>
  workspaceId?: string
}

/**
 * Compare this device's entities with what the server last had. Returns the changes to push
 * (new or edited ones, and tombstones for ones that are gone). Each is stamped with the moment it was edited (`edits`, noted as it happened),
 * and only with `now` when that is not known: an edit made offline, or one that waited for a send, must not look newer than what was done meanwhile elsewhere.
 */
export function localChanges(entities: Entity[], memory: SyncMemory, now: number, hold: ReadonlySet<string> = new Set(), edits: Readonly<Record<string, number>> = {}): { changes: Change[]; stamps: Record<string, number> } {
  const changes: Change[] = []
  const stamps = { ...memory.stamps }
  const seen = new Set<string>()
  for (const e of entities) {
    const key = keyOf(e.kind, e.id)
    seen.add(key)
    if (hold.has(key)) continue // (still being edited: it goes out when the panel is closed)
    if (memory.known[key] === hashOf(e.data)) continue
    const at = Math.min(edits[key] ?? now, now)
    stamps[key] = at
    // moved between workspaces (a group being shared, or taken back): it is gone from the old one and new in the other
    const was = memory.wsOf[key]
    if (memory.known[key] !== undefined && was !== e.workspaceId) changes.push({ kind: e.kind, id: e.id, data: null, updatedAt: at, ...(was ? { workspaceId: was } : {}) })
    changes.push({ kind: e.kind, id: e.id, data: e.data, updatedAt: at, ...(e.workspaceId ? { workspaceId: e.workspaceId } : {}) })
  }
  for (const key of Object.keys(memory.known)) {
    if (seen.has(key)) continue
    const [kind, ...rest] = key.split(':')
    const at = Math.min(edits[key] ?? now, now)
    stamps[key] = at
    const workspaceId = memory.wsOf[key]
    changes.push({ kind: kind as Kind, id: rest.join(':'), data: null, updatedAt: at, ...(workspaceId ? { workspaceId } : {}) })
  }
  return { changes, stamps }
}

/**
 * Which pulled changes to apply. A pulled change is skipped when the entity was edited here
 * after the push was prepared (`pushed` holds the hash we sent): that newer edit goes out next time.
 */
export function remoteToApply(remote: Change[], current: Map<string, string>, pushed: Map<string, string>): Change[] {
  return remote.filter((c) => {
    const key = keyOf(c.kind, c.id)
    const before = pushed.get(key)
    const now = current.get(key)
    return before === now // untouched since we looked, or both absent
  })
}
