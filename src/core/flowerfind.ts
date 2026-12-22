/**
 * Flower Find: an N by N grid of bubbles in N coloured regions. One bubble of each region hides a flower; there is one flower in every
 * row and every column, and no two flowers touch (diagonals count). Each puzzle has exactly one answer, so a guess is plainly right or wrong.
 */
export interface Puzzle {
  n: number
  /** region[r][c]: which colour (0..n-1) the bubble at row r, column c belongs to */
  region: number[][]
  /** flower[r]: the column of the flower in row r */
  flower: number[]
}

/** How many ways the flowers can be placed (counting stops at `cap`). */
export function countSolutions(region: number[][], cap = 2): number {
  const n = region.length
  const cols = new Array<boolean>(n).fill(false)
  const regs = new Array<boolean>(n).fill(false)
  let found = 0
  const place = (r: number, prev: number) => {
    if (found >= cap) return
    if (r === n) return void found++
    for (let c = 0; c < n; c++) {
      if (cols[c] || regs[region[r][c]] || Math.abs(c - prev) < 2) continue
      cols[c] = regs[region[r][c]] = true
      place(r + 1, c)
      cols[c] = regs[region[r][c]] = false
    }
  }
  place(0, -10)
  return found
}

/** Flowers that follow the rules (a random one): a column for each row, none in line or touching. */
function placeFlowers(n: number, rng: () => number): number[] | null {
  const out: number[] = []
  const used = new Array<boolean>(n).fill(false)
  const go = (r: number): boolean => {
    if (r === n) return true
    const order = Array.from({ length: n }, (_, i) => i).sort(() => rng() - 0.5)
    for (const c of order) {
      if (used[c] || (r > 0 && Math.abs(c - out[r - 1]) < 2)) continue
      used[c] = true
      out[r] = c
      if (go(r + 1)) return true
      used[c] = false
    }
    return false
  }
  return go(0) ? out : null
}

/** Grow n connected regions outward from the flowers' bubbles until the grid is full. */
function growRegions(n: number, flower: number[], rng: () => number): number[][] {
  const region = Array.from({ length: n }, () => new Array<number>(n).fill(-1))
  const edge: [number, number][] = []
  flower.forEach((c, r) => ((region[r][c] = r), edge.push([r, c])))
  let left = n * n - n
  while (left > 0) {
    const i = Math.floor(rng() * edge.length)
    const [r, c] = edge[i]
    const next = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dr, dc]) => [r + dr, c + dc] as const).filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && region[a][b] < 0)
    if (!next.length) {
      edge.splice(i, 1)
      continue
    }
    const [a, b] = next[Math.floor(rng() * next.length)]
    region[a][b] = region[r][c]
    edge.push([a, b])
    left--
  }
  return region
}

/** A new puzzle of size n with exactly one solution. */
export function makePuzzle(n: number, rng: () => number = Math.random): Puzzle {
  let best: Puzzle | null = null
  for (let tries = 0; tries < 3000; tries++) {
    const flower = placeFlowers(n, rng)
    if (!flower) continue
    const region = growRegions(n, flower, rng)
    best = { n, region, flower }
    if (countSolutions(region) === 1) return best
  }
  return best! // (practically unreachable for the sizes in the game)
}

/** The cells next to (r, c), diagonals too. */
export const around = (n: number, r: number, c: number): [number, number][] => {
  const out: [number, number][] = []
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && r + dr >= 0 && c + dc >= 0 && r + dr < n && c + dc < n) out.push([r + dr, c + dc])
  return out
}

/** The size of the puzzle for the nth one solved in a game: 5, then bigger, up to 8. */
export const sizeFor = (solved: number) => Math.min(8, 5 + Math.floor(solved / 2))
