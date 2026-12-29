import { describe, expect, it } from 'vitest'
import { levelSpec, loseRowFor, scatter, addRow, centre, COLS, coloursOn, fly, isCleared, isLost, land, LOSE_ROW, makeGrid, neighbours, ROW_H, rowLen, type Grid } from './bubbleshot'

const empty = (rows: number): Grid => ({ off: 0, cols: COLS, rows: Array.from({ length: rows }, (_, r) => Array(rowLen(r, 0)).fill(null)) })

describe('bubble shooter', () => {
  it('lays out a hex grid with short odd rows', () => {
    expect(rowLen(0, 0)).toBe(COLS)
    expect(rowLen(1, 0)).toBe(COLS - 1)
    expect(centre(0, 0, 0)).toEqual({ x: 1, y: 1 })
    expect(centre(1, 0, 0).x).toBe(2)
    expect(centre(1, 0, 0).y).toBeCloseTo(1 + ROW_H)
  })

  it('neighbours are all touching (two radii apart)', () => {
    const g = empty(4)
    for (const cell of [{ r: 1, c: 3 }, { r: 2, c: 3 }, { r: 0, c: 0 }]) {
      const p = centre(cell.r, cell.c, g.off)
      for (const n of neighbours(g, cell)) {
        const q = centre(n.r, n.c, g.off)
        expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeCloseTo(2, 5)
      }
    }
  })

  it('pops three of a colour and drops what hung from them', () => {
    const g = empty(4)
    g.rows[0][0] = 1
    g.rows[0][1] = 1
    g.rows[1][0] = 2 // hangs from row 0 col 0/1 only
    const l = land(g, { r: 0, c: 2 }, 1)
    expect(l.popped).toHaveLength(3)
    expect(l.dropped).toEqual([{ r: 1, c: 0 }])
    expect(isCleared(l.grid)).toBe(true)
  })

  it('two of a colour stay put', () => {
    const g = empty(3)
    g.rows[0][0] = 1
    const l = land(g, { r: 0, c: 1 }, 1)
    expect(l.popped).toHaveLength(0)
    expect(l.grid.rows[0][1]).toBe(1)
  })

  it('a shot straight up sticks to the ceiling; one at an angle bounces off a wall', () => {
    const g = empty(3)
    const up = fly(g, WIDTH_MID, 20, Math.PI / 2)
    expect(up.cell.r).toBe(0)
    const side = fly(g, 3, 20, Math.PI * 0.95)
    expect(side.path.length).toBeGreaterThan(2) // it bounced
    expect(side.path.some((p) => p.x <= 1.0001)).toBe(true)
  })

  it('a shot stops under the bubble it hits', () => {
    const g = empty(4)
    g.rows[0][4] = 0
    const f = fly(g, centre(0, 4, 0).x, 20, Math.PI / 2)
    expect(f.cell.r).toBe(1)
  })

  it('adding a row flips which rows are short, and the game is lost when bubbles reach the line', () => {
    const g = makeGrid(3, 3, () => 0)
    const h = addRow(g, 3, () => 0)
    expect(h.rows).toHaveLength(4)
    expect(rowLen(0, h.off)).toBe(h.rows[0].length)
    const deep = empty(LOSE_ROW + 2)
    deep.rows[LOSE_ROW][0] = 0
    expect(isLost(deep)).toBe(true)
    expect(coloursOn(deep)).toEqual([0])
  })

  it('levels get harder: wider boards (smaller bubbles), more colours and rows, an earlier ceiling', () => {
    const a = levelSpec(1, 5)
    const b = levelSpec(5, 5)
    const z = levelSpec(30, 5)
    expect(a.cols).toBeLessThan(b.cols)
    expect(z.cols).toBe(COLS)
    expect(a.colours).toBeLessThan(b.colours)
    expect(b.misses).toBeLessThan(a.misses)
    expect(z.misses).toBeGreaterThanOrEqual(2)
    // the size changes gently: no level changes the width by more than one column
    for (let l = 1; l < 12; l++) expect(levelSpec(l + 1, 5).cols - levelSpec(l, 5).cols).toBeLessThanOrEqual(1)
    expect(a.rows).toBeLessThan(loseRowFor(a.cols))
    expect(z.rows).toBeLessThan(loseRowFor(z.cols))
  })

  it('harder in the ways planned: three colours to start and one more every other level (up to six), 6 misses falling to 2 by level 5, loners from level 5', () => {
    expect(levelSpec(1, 6).colours).toBe(3)
    expect(levelSpec(2, 6).colours).toBe(3)
    expect(levelSpec(3, 6).colours).toBe(4)
    expect(levelSpec(9, 6).colours).toBe(6)
    expect(levelSpec(1, 6).misses).toBe(6)
    expect(levelSpec(5, 6).misses).toBe(2)
    expect(levelSpec(4, 6).loners).toBe(0)
    expect(levelSpec(8, 6).loners).toBeGreaterThan(0)
  })

  it('scatter leaves bubbles that no neighbour matches', () => {
    let n = 0
    const g = makeGrid(6, 5, () => 0, 8) // all one colour
    scatter(g, 5, 6, () => (n = (n * 7 + 3) % 10) / 10)
    const lone = g.rows.flatMap((row, r) => row.map((v, c) => ({ v, r, c }))).filter(({ v, r, c }) => v !== 0 && neighbours(g, { r, c }).every((x) => g.rows[x.r]?.[x.c] !== v))
    expect(lone.length).toBeGreaterThan(0)
  })

  it('a narrow board bounces off its own walls and is lost sooner', () => {
    const g = makeGrid(2, 3, () => 0, 6)
    const f = fly(g, 6, 10, Math.PI * 0.1)
    expect(Math.max(...f.path.map((p) => p.x))).toBeLessThanOrEqual(11.0001)
    expect(loseRowFor(6)).toBeLessThan(loseRowFor(10))
  })
})

const WIDTH_MID = 10
