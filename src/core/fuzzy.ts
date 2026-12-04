// Small typo-tolerant matcher for tag autocomplete.

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
    prev = cur
  }
  return prev[b.length]
}

/**
 * Score 0..1 of how well `query` matches `target` (1 = identical). Better matches score higher, and looser kinds of match need more letters
 * before they count, as in any typeahead: the start of the name, or of any word in it, from the first letter ("j" or "jap" -> "Trip to Japan");
 * the middle of a word from three letters ("apa"); a letter or two wrong from four ("engilsh" -> "English"); and letters picked out in order
 * ("gdn" -> "Garden") from three.
 */
export function fuzzyScore(query: string, target: string): number {
  const q = norm(query)
  const t = norm(target)
  if (!q) return 0
  if (q === t) return 1
  if (t.startsWith(q)) return 0.95 - Math.min(0.1, (t.length - q.length) * 0.01) // (the start of the name beats the start of a later word, however long the name)
  // the start of any word in the name ("jap" in "Trip to Japan"): from the first letter
  if (t.split(/[\s/_-]+/).some((w) => w.startsWith(q))) return 0.8
  // the middle of a word ("apa" in "Japan"): only once it is long enough not to match half the list
  if (q.length >= 3 && t.includes(q)) return 0.75

  let best = 0
  // typo tolerance against the whole name and each word
  const candidates = [t, ...t.split(/[\s/_-]+/)]
  for (const c of candidates) {
    const slice = c.length > q.length ? c.slice(0, q.length + 1) : c
    for (const piece of [c, slice]) {
      const dist = levenshtein(q, piece)
      const maxLen = Math.max(q.length, piece.length)
      const sim = 1 - dist / maxLen
      const allowed = q.length <= 3 ? 0 : q.length <= 5 ? 1 : 2
      if (dist <= allowed) best = Math.max(best, 0.5 + sim * 0.3)
    }
  }
  // subsequence match
  let qi = 0
  for (let i = 0; i < t.length && qi < q.length; i++) if (t[i] === q[qi]) qi++
  if (qi === q.length && q.length >= 3) best = Math.max(best, 0.4 + (q.length / t.length) * 0.2)
  return best
}

/** Best matches first. `bonus` is a small push for things used often (it orders close matches; it never lets a poor match in). */
export function fuzzyRank<T>(query: string, items: T[], text: (t: T) => string, min = 0.4, bonus?: (t: T) => number): T[] {
  return items
    .map((item) => ({ item, score: fuzzyScore(query, text(item)) }))
    .filter((x) => x.score >= min)
    .map((x) => ({ item: x.item, score: x.score + (bonus ? bonus(x.item) : 0) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item)
}

export const sameName = (a: string, b: string) => norm(a) === norm(b)
