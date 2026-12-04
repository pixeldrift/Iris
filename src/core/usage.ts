import type { Folder, Person, Task } from './types'

/** How much each group (and person) is used: how many items carry it, and when one was last made. Drives "often used" and nudges ties between equal matches. */
export interface Usage {
  count: number
  last: number
}

export function usageOf(tasks: Pick<Task, 'folderIds' | 'personIds' | 'createdAt' | 'draft'>[]): { folders: Map<string, Usage>; people: Map<string, Usage> } {
  const folders = new Map<string, Usage>()
  const people = new Map<string, Usage>()
  const bump = (m: Map<string, Usage>, id: string, at: number) => {
    const u = m.get(id) ?? { count: 0, last: 0 }
    u.count++
    u.last = Math.max(u.last, at)
    m.set(id, u)
  }
  for (const t of tasks) {
    if (t.draft) continue
    for (const f of t.folderIds) bump(folders, f, t.createdAt)
    for (const p of t.personIds) bump(people, p, t.createdAt)
  }
  return { folders, people }
}

/** A small push for the ones used most (never enough to beat a clearly better match): at most 0.05, growing slowly with how often. */
export const usageBonus = (u: Usage | undefined): number => (u ? Math.min(0.05, Math.log1p(u.count) * 0.015) : 0)

/** The most used first (then the most recent), without the ones to leave out. */
export function oftenUsed<T extends Folder | Person>(items: T[], usage: Map<string, Usage>, skip: ReadonlySet<string>, limit: number): T[] {
  return items
    .filter((x) => !skip.has(x.id) && (usage.get(x.id)?.count ?? 0) > 0)
    .sort((a, b) => (usage.get(b.id)!.count - usage.get(a.id)!.count) || (usage.get(b.id)!.last - usage.get(a.id)!.last))
    .slice(0, limit)
}
