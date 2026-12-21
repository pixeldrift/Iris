/**
 * The rules of the bubble shooter (Gravity's game), kept apart from the drawing so they can be tested.
 * Bubbles hang from the ceiling in a hex grid: even rows have COLS cells, odd rows COLS - 1, shifted half a cell. A bubble is
 * fired from the bottom, bounces off the side walls, and sticks to the first bubble (or the ceiling) it touches. Three or more
 * of a colour together pop, and whatever then hangs from nothing falls. Sizes are in bubble radii (a bubble has radius 1).
 */
export const COLS = 10
export const ROW_H = Math.sqrt(3)
/** The line below which a bubble ends the game, in rows. */
export const LOSE_ROW = 13
export const MISSES_PER_ROW = 6

/** A grid of colour indices (null = empty). `off` flips which rows are the short, shifted ones as rows are added at the top. `cols` is how wide it is (fewer columns = bigger bubbles on the same screen). */
export interface Grid {
  rows: (number | null)[][]
  off: 0 | 1
  cols: number
  /** the row that ends the game (a tall screen allows more rows than the usual for its width) */
  loseRow?: number
  /** Mixed-sizes mode: the centres of the big bubbles. A big bubble fills its centre cell and the six around it (all marked `BIG + colour`). */
  bigs?: Cell[]
}

/** A cell value of BIG or more belongs to a big bubble; the colour is the value less BIG. */
export const BIG = 100
/** How much bigger than a normal bubble a big one is drawn (radii). */
export const BIG_R = 2.7
export const isBigCell = (v: number | null): v is number => v !== null && v >= BIG
export const colourOf = (v: number) => v % BIG

/** How a level plays: early boards have few, big bubbles in few colours; each level adds columns, colours and rows, and the ceiling comes down sooner. */
export interface LevelSpec {
  cols: number
  rows: number
  colours: number
  /** shots that pop nothing before the ceiling comes down */
  misses: number
  /** how many big bubbles (mixed-sizes mode only) */
  bigs: number
}
export const MIN_COLS = 6
export const levelSpec = (level: number, maxColours: number, mixed = false): LevelSpec => {
  // the bubbles shrink a little every second level (not a big jump at the start), the ceiling comes down sooner and sooner
  const cols = Math.min(COLS, MIN_COLS + Math.floor((level - 1) / 2))
  return { cols, rows: Math.min(loseRowFor(cols) - 3, 3 + Math.ceil(level * 1.5)), colours: Math.max(2, Math.min(maxColours, 2 + level)), misses: level >= 8 ? 2 : Math.max(3, 7 - level), bigs: mixed ? Math.min(4, 1 + Math.floor(level / 2)) : 0 }
}
/** The row that ends the game, scaled with the width (a narrower board is a shorter one, the same shape with bigger bubbles). */
export const loseRowFor = (cols: number) => Math.round((LOSE_ROW * cols) / COLS)
export const loseRowOf = (g: Grid) => g.loseRow ?? loseRowFor(g.cols)
export const widthOf = (cols: number) => cols * 2
export interface Cell {
  r: number
  c: number
}

export const isShort = (row: number, off: number) => (row + off) % 2 === 1
export const rowLen = (row: number, off: number, cols = COLS) => (isShort(row, off) ? cols - 1 : cols)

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
  return out.filter((n) => n.r >= 0 && n.r < g.rows.length && n.c >= 0 && n.c < rowLen(n.r, g.off, g.cols))
}

export const at = (g: Grid, { r, c }: Cell) => g.rows[r]?.[c] ?? null

export function makeGrid(rows: number, colours: number, rng: () => number = Math.random, cols = COLS, loseRow?: number, bigs = 0): Grid {
  const g: Grid = { rows: [], off: 0, cols, loseRow, bigs: [] }
  for (let r = 0; r < rows; r++) g.rows.push(Array.from({ length: rowLen(r, 0, cols) }, () => Math.floor(rng() * colours)))
  // big bubbles: a flower of seven cells in one colour, in the middle of the board
  for (let tries = 0; tries < 60 && (g.bigs?.length ?? 0) < bigs && rows >= 3; tries++) {
    const r = 1 + Math.floor(rng() * (rows - 2))
    const c = 1 + Math.floor(rng() * Math.max(1, rowLen(r, 0, cols) - 2))
    const flower = flowerOf(g, { r, c })
    if (!flower || flower.some((x) => isBigCell(at(g, x)))) continue
    const colour = Math.floor(rng() * colours)
    for (const x of flower) g.rows[x.r][x.c] = BIG + colour
    g.bigs!.push({ r, c })
  }
  return g
}

/** The seven cells a big bubble centred on `c` would fill, or null if they do not all exist. */
export function flowerOf(g: Grid, c: Cell): Cell[] | null {
  const n = neighbours(g, c)
  return n.length === 6 ? [c, ...n] : null
}

/** A new row at the top, pushing the rest down. */
export function addRow(g: Grid, colours: number, rng: () => number = Math.random): Grid {
  const off = (1 - g.off) as 0 | 1
  return { off, cols: g.cols, loseRow: g.loseRow, bigs: (g.bigs ?? []).map((b) => ({ r: b.r + 1, c: b.c })), rows: [Array.from({ length: rowLen(0, off, g.cols) }, () => Math.floor(rng() * colours)), ...g.rows] }
}

/** Which colours are still on the board (the next bubble is always one of these, so it can always be matched). */
export const coloursOn = (g: Grid): number[] => [...new Set(g.rows.flat().filter((x): x is number => x !== null).map(colourOf))]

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
    if (px < 1 || px > widthOf(g.cols) - 1) {
      px = px < 1 ? 1 : widthOf(g.cols) - 1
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
    for (let c = 0; c < rowLen(r, g.off, g.cols); c++) {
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
  /** normal bubbles popped */
  popped: Cell[]
  /** normal bubbles that came loose */
  dropped: Cell[]
  /** big bubbles that were hit and shrank to one normal bubble: where the big one was centred, and the cell the normal one stays in */
  shrunk: { from: Cell; to: Cell }[]
  /** big bubbles (their centres) that came loose */
  droppedBigs: Cell[]
}

/**
 * Stick a bubble of `colour` in `cell`. A group of three or more of a colour pops (a big bubble counts as one of them); a big bubble that is
 * in the group, or touches a bubble that pops, shrinks to one normal bubble. Then whatever hangs from nothing comes loose.
 */
export function land(g: Grid, cell: Cell, colour: number): Landing {
  const rows = g.rows.map((r) => [...r])
  while (rows.length <= cell.r) rows.push(Array.from({ length: rowLen(rows.length, g.off, g.cols) }, () => null))
  const bigs = [...(g.bigs ?? [])]
  const next: Grid = { rows, off: g.off, cols: g.cols, loseRow: g.loseRow, bigs }
  rows[cell.r][cell.c] = colour
  const key = (n: Cell) => n.r * 100 + n.c
  /** the centre of the big bubble a cell belongs to */
  const ownerOf = (n: Cell): Cell | undefined => bigs.find((b) => (b.r === n.r && b.c === n.c) || neighbours(next, b).some((m) => m.r === n.r && m.c === n.c))
  const hue = (n: Cell) => {
    const v = at(next, n)
    return v === null ? -1 : colourOf(v)
  }
  const group = [cell]
  const seen = new Set([key(cell)])
  for (let i = 0; i < group.length; i++) {
    for (const n of neighbours(next, group[i])) {
      if (!seen.has(key(n)) && hue(n) === colour) (seen.add(key(n)), group.push(n))
    }
  }
  const normals = group.filter((n) => !isBigCell(at(next, n)))
  const groupBigs = new Set(group.filter((n) => isBigCell(at(next, n))).map((n) => key(ownerOf(n)!)))
  const popped = normals.length + groupBigs.size >= 3 ? normals : []
  const shrunk: { from: Cell; to: Cell }[] = []
  if (normals.length + groupBigs.size >= 3) {
    const hit = new Set<number>(groupBigs)
    for (const p of popped) for (const n of neighbours(next, p)) if (isBigCell(at(next, n))) hit.add(key(ownerOf(n)!))
    for (const p of popped) rows[p.r][p.c] = null
    for (const b of bigs.filter((x) => hit.has(key(x)))) {
      const colourHere = colourOf(rows[b.r][b.c]!)
      // what is left is the upper cell that still has something above it to hang from (so it does not just fall away)
      const cells = [b, ...neighbours(next, b)]
      const top = Math.min(...cells.map((x) => x.r))
      const uppers = cells.filter((x) => x.r === top)
      const keep = uppers.find((x) => neighbours(next, x).some((m) => m.r < x.r && at(next, m) !== null && !cells.some((y) => y.r === m.r && y.c === m.c))) ?? uppers[0]
      for (const x of cells) rows[x.r][x.c] = null
      rows[keep.r][keep.c] = colourHere
      bigs.splice(bigs.indexOf(b), 1)
      shrunk.push({ from: b, to: keep })
    }
  }
  const dropped: Cell[] = []
  const droppedBigs: Cell[] = []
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
    for (const b of [...bigs]) {
      if (!hold.has(key(b))) (droppedBigs.push(b), bigs.splice(bigs.indexOf(b), 1))
    }
    rows.forEach((row, r) =>
      row.forEach((v, c) => {
        if (v !== null && !hold.has(key({ r, c }))) {
          if (!isBigCell(v)) dropped.push({ r, c })
          row[c] = null
        }
      }),
    )
  }
  // empty rows at the bottom are trimmed, so "the lowest bubble" is the length
  while (rows.length > 1 && rows[rows.length - 1].every((v) => v === null)) rows.pop()
  return { grid: next, popped, dropped, shrunk, droppedBigs }
}

export const lowestRow = (g: Grid): number => {
  for (let r = g.rows.length - 1; r >= 0; r--) if (g.rows[r].some((v) => v !== null)) return r
  return -1
}
export const isCleared = (g: Grid) => lowestRow(g) < 0
export const isLost = (g: Grid) => lowestRow(g) >= loseRowOf(g)

/** Points: 10 for each bubble popped, 20 for each one that falls (more for bigger drops). */
export const points = (popped: number, dropped: number) => popped * 10 + dropped * 20 + (dropped > 4 ? dropped * 10 : 0)
