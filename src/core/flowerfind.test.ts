import { describe, expect, it } from 'vitest'
import { around, countSolutions, makePuzzle, sizeFor } from './flowerfind'

describe('flower find', () => {
  for (const n of [5, 6, 7, 8]) {
    it(`makes a valid puzzle with one answer at ${n}x${n}`, () => {
      const t = Date.now()
      const p = makePuzzle(n)
      expect(Date.now() - t).toBeLessThan(4000)
      expect(countSolutions(p.region)).toBe(1)
      // one flower per row, column and colour; none touching
      expect(new Set(p.flower).size).toBe(n)
      expect(new Set(p.flower.map((c, r) => p.region[r][c])).size).toBe(n)
      p.flower.forEach((c, r) => around(n, r, c).forEach(([a, b]) => expect(p.flower[a] === b).toBe(false)))
      // every colour is one connected patch
      for (let k = 0; k < n; k++) {
        const cells = p.region.flatMap((row, r) => row.map((v, c) => (v === k ? [r, c] : null)).filter(Boolean)) as [number, number][]
        const seen = new Set<string>([cells[0].join()])
        const queue = [cells[0]]
        for (const [r, c] of queue) for (const [a, b] of around(n, r, c)) if ((a === r || b === c) && p.region[a][b] === k && !seen.has(`${a},${b}`)) (seen.add(`${a},${b}`), queue.push([a, b]))
        expect(seen.size).toBe(cells.length)
      }
    })
  }
  it('gets bigger as games go on', () => {
    expect(sizeFor(0)).toBe(5)
    expect(sizeFor(10)).toBe(8)
    expect(sizeFor(99)).toBe(8)
  })
})
