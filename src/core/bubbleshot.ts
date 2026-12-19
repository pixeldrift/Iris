/**
 * The rules of the bubble shooter (Gravity's game), kept apart from the drawing so they can be tested.
 * Bubbles hang from the ceiling in a hex grid: even rows have COLS cells, odd rows COLS - 1, shifted half a cell. A bubble is
 * fired from the bottom, bounces off the side walls, and sticks to the first bubble (or the ceiling) it touches. Three or more
 * of a colour together pop, and whatever then hangs from nothing falls. Sizes are in bubble radii (a bubble has radius 1).
 */
export const COLS = 10
export const ROW_H = Math.sqrt(3)
export const WIDTH = COLS * 2
/** The line below which a bubble ends the game, in rows. */
export const LOSE_ROW = 11
export const MISSES_PER_ROW = 6

/** A grid of colour indices (null = empty). `off` flips which rows are the short, shifted ones as rows are added at the top. */
export interface Grid {
  rows: (number | null)[][]
  off: 0 | 1
}
export interface Cell {
  r: number
  c: number
}

export const isShort = (row: number, off: number) => (row + off) % 2 === 1
export const rowLen = (row: number, off: number) => (isShort(row, off) ? COLS - 1 : COLS)

export function centre(row: number, col: number, off: number): { x: number; y: number } {
  return { x: 1 + col * 2 + (isShort(row, off) ? 1 : 0), y: 1 + row * ROW_H }
}

export function neighbours(g: Grid, { r, c }: Cell): Cell[] {
  const shift = isShort(r, g.off) ? 1 : 0 // a short row sits half a cell to the right of a long one
  const out: Cell[] = [
    { r, c: c - 1 },
    { r, c: c + 1 },
  ]
  for (const dr of [-1, 1]) {
    const nr = r + dr
    // from a long row the cells above/below are c-1 and c; from a short row they are c and c+1
    out.push({ r: nr, c: c - 1 + shift }, { r: nr, c: c + shift })
  }
  return out.filter((n) => n.r >= 0 && n.r < g.rows.length && n.c >= 0 && n.c < rowLen(n.r, g.off))
}

export const at = (g: Grid, { r, c }: Cell) => g.rows[r]?.[c] ?? null

export function makeGrid(rows: number, colours: number, rng: () => number = Math.random): Grid {
  const g: Grid = { rows: [], off: 0 }
  for (let r = 0; r < rows; r++) g.rows.push(Array.from({ length: rowLen(r, 0) }, () => Math.floor(rng() * colours)))
  return g
}

/** A new row at the top, pushing the rest down. */
export function addRow(g: Grid, colours: number, rng: () => number = Math.random): Grid {
  const off = (1 - g.off) as 0 | 1
  return { off, rows: [Array.from({ length: rowLen(0, off) }, () => Math.floor(rng() * colours)), ...g.rows] }
}

/** Which colours are still on the board (the next bubble is always one of these, so it can always be matched). */
export const coloursOn = (g: Grid): number[] => [...new Set(g.rows.flat().filter((x): x is number => x !== null))]

export interface Flight {
  /** the points the bubble passes through (bounces are corners), ending where it stopped */
  path: { x: number; y: number }[]
  /** the empty cell it settles in */
  cell: Cell
}

/** Fire from (x, y) at an angle (radians, 0 = right, PI/2 = straight up): bounce off the walls, stop at a bubble or the ceiling. */
export function fly(g: Grid, x: number, y: number, angle: number): Flight {
  let dx = Math.cos(angle)
  let dy = -Math.sin(angle)
  const path = [{ x, y }]
  const STEP = 0.1
  let px = x
  let py = y
  const touching = (): boolean => {
    if (py <= 1) return true
    const row = Math.round((py - 1) / ROW_H)
    for (let r = Math.max(0, row - 1); r <= Math.min(g.rows.length - 1, row + 1); r++) {
      for (let c = 0; c < g.rows[r].length; c++) {
        if (g.rows[r][c] === null) continue
        const p = centre(r, c, g.off)
        if ((p.x - px) ** 2 + (p.y - py) ** 2 < 1.85 ** 2) return true // (a little under two radii: it counts as touching)
      }
    }
    return false
  }
  for (let i = 0; i < 4000; i++) {
    px += dx * STEP
    py += dy * STEP
    if (px < 1 || px > WIDTH - 1) {
      px = px < 1 ? 1 : WIDTH - 1
      dx = -dx
      path.push({ x: px, y: py })
    }
    if (touching()) break
  }
  path.push({ x: px, y: py })
  // the empty cell nearest to where it stopped
  const rowsNeeded = Math.max(g.rows.length, Math.round((py - 1) / ROW_H) + 2)
  let best: Cell = { r: 0, c: 0 }
  let bestD = Infinity
  for (let r = 0; r < rowsNeeded; r++) {
    for (let c = 0; c < rowLen(r, g.off); c++) {
      if (r < g.rows.length && g.rows[r][c] !== null) continue
      const p = centre(r, c, g.off)
      const d = (p.x - px) ** 2 + (p.y - py) ** 2
      if (d < bestD) ((bestD = d), (best = { r, c }))
    }
  }
  return { path, cell: best }
}

export interface Landing {
  grid: Grid
  popped: Cell[]
  dropped: Cell[]
}

/** Stick a bubble of `colour` in `cell`; pop its colour group if three or more, then drop whatever hangs from nothing. */
export function land(g: Grid, cell: Cell, colour: number): Landing {
  const rows = g.rows.map((r) => [...r])
  while (rows.length <= cell.r) rows.push(Array.from({ length: rowLen(rows.length, g.off) }, () => null))
  const next: Grid = { rows, off: g.off }
  rows[cell.r][cell.c] = colour
  const key = (n: Cell) => n.r * 100 + n.c
  const group = [cell]
  const seen = new Set([key(cell)])
  for (let i = 0; i < group.length; i++) {
    for (const n of neighbours(next, group[i])) {
      if (!seen.has(key(n)) && at(next, n) === colour) (seen.add(key(n)), group.push(n))
    }
  }
  const popped = group.length >= 3 ? group : []
  for (const p of popped) rows[p.r][p.c] = null
  const dropped: Cell[] = []
  if (popped.length) {
    // everything still joined to the ceiling stays; the rest falls
    const hold = new Set<number>()
    const queue: Cell[] = []
    for (let c = 0; c < rows[0].length; c++) if (rows[0][c] !== null) (queue.push({ r: 0, c }), hold.add(key({ r: 0, c })))
    for (let i = 0; i < queue.length; i++) {
      for (const n of neighbours(next, queue[i])) {
        if (!hold.has(key(n)) && at(next, n) !== null) (hold.add(key(n)), queue.push(n))
      }
    }
    rows.forEach((row, r) =>
      row.forEach((v, c) => {
        if (v !== null && !hold.has(key({ r, c }))) (dropped.push({ r, c }), (row[c] = null))
      }),
    )
  }
  // empty rows at the bottom are trimmed, so "the lowest bubble" is the length
  while (rows.length > 1 && rows[rows.length - 1].every((v) => v === null)) rows.pop()
  return { grid: next, popped, dropped }
}

export const lowestRow = (g: Grid): number => {
  for (let r = g.rows.length - 1; r >= 0; r--) if (g.rows[r].some((v) => v !== null)) return r
  return -1
}
export const isCleared = (g: Grid) => lowestRow(g) < 0
export const isLost = (g: Grid) => lowestRow(g) >= LOSE_ROW

/** Points: 10 for each bubble popped, 20 for each one that falls (more for bigger drops). */
export const points = (popped: number, dropped: number) => popped * 10 + dropped * 20 + (dropped > 4 ? dropped * 10 : 0)
