/**
 * Sling Pop: bubbles are pulled back and let go like a bow. The one in flight bounces off the walls and off other bubbles, slows, and comes to
 * rest, then swells until it touches a wall or a neighbour. A bubble that is hit takes a point of 5 and pops when it is full; a pop gives
 * every bubble near it a point as well. A bubble in flight that comes back below the line ends the game.
 * The world is 1000 wide, with y down; the tuning is all in the constants below.
 */
export const WIDTH = 1000
export const HITS = 5
/** the size a bubble is launched at, and the largest one may swell to */
export const R0 = 38
export const R_MAX = 420
/** velocity per unit of pull; the longest pull; the slowing (per second); and the speed at which it counts as stopped */
export const GAIN = 11.5
export const MAX_PULL = 200
export const MIN_PULL = 28
export const DRAG = 0.9
export const REST_SPEED = 32
/** how fast a bubble swells (units a second) and the gap it leaves */
export const GROW = 420
export const GAP = 0
/** a pop reaches the bubbles whose edges are within this many of its own radius */
export const NEAR = 0.9

export interface Ball {
  id: number
  x: number
  y: number
  r: number
  hue: number
  hits: number
}
export interface Shot {
  x: number
  y: number
  r: number
  vx: number
  vy: number
  hue: number
  /** has been above the line (so touching the line again, by its edge, ends the game) */
  crossed: boolean
  /** swelling toward this size once it has stopped (null while it is still moving) */
  growTo: number | null
  /** its size when it began to swell, and how long it has swollen (it eases in and out) */
  growFrom: number
  growT: number
}
export interface World {
  /** height of the world */
  h: number
  /** the divider's y */
  line: number
}
export type Event =
  | { type: 'wall' }
  | { type: 'hit'; id: number; full: boolean }
  /** `depth` is how far along a chain of pops it is (0 for the bubble that was struck) */
  | { type: 'pop'; id: number; depth: number }
  | { type: 'point'; id: number }
  | { type: 'rest' }
  | { type: 'fizzle' }
  | { type: 'settled'; ball: Ball }
  | { type: 'lost' }

/** (scaled to the height of the world, so the longest pull carries a bubble most of the way up, whatever shape the space is) */
export const velocityFor = (pullX: number, pullY: number, h = 1500): { vx: number; vy: number } => ({ vx: -pullX * GAIN * (h / 1500), vy: -pullY * GAIN * (h / 1500) })

/**
 * The pull as the bubble shows it, like the rubber band at the end of a scrolling list: it follows the finger at first, then gives less and less
 * the farther back it goes, never quite reaching MAX_PULL. The power comes from this same length.
 */
export function rubberPull(dx: number, dy: number): { dx: number; dy: number; len: number } {
  const raw = Math.hypot(dx, dy)
  if (raw === 0) return { dx: 0, dy: 0, len: 0 }
  const len = MAX_PULL * (1 - Math.exp(-raw / MAX_PULL))
  return { dx: (dx / raw) * len, dy: (dy / raw) * len, len }
}

/** How big a bubble at (x, y) may swell: until it touches a wall, the divider or a neighbour. */
export function room(world: World, balls: Ball[], x: number, y: number): number {
  let r = Math.min(R_MAX, x - GAP, WIDTH - x - GAP, y - GAP, world.line - y - GAP)
  for (const b of balls) r = Math.min(r, Math.hypot(b.x - x, b.y - y) - b.r - GAP)
  return r
}

/** A bubble was struck: it takes a point, and popping gives the ones near it a point too (which can pop them in turn). Mutates `balls`. */
export function strike(balls: Ball[], id: number, events: Event[]): void {
  const first = balls.find((b) => b.id === id)
  if (!first) return
  first.hits++
  events.push({ type: 'hit', id, full: first.hits >= HITS })
  const queue: { b: Ball; depth: number }[] = first.hits >= HITS ? [{ b: first, depth: 0 }] : []
  const gone = new Set<number>(queue.map((q) => q.b.id))
  for (let i = 0; i < queue.length; i++) {
    const { b, depth } = queue[i]
    events.push({ type: 'pop', id: b.id, depth })
    for (const o of balls) {
      if (gone.has(o.id)) continue
      if (Math.hypot(o.x - b.x, o.y - b.y) - b.r - o.r > NEAR * b.r) continue
      o.hits++
      events.push({ type: 'point', id: o.id })
      if (o.hits >= HITS) {
        gone.add(o.id)
        queue.push({ b: o, depth: depth + 1 })
      }
    }
  }
  for (let i = balls.length - 1; i >= 0; i--) if (gone.has(balls[i].id)) balls.splice(i, 1)
}

/** Move the bubble in flight on by `dt` seconds. Mutates `shot` and `balls`; returns what happened. `shot` is null once it has settled. */
export function step(world: World, balls: Ball[], shot: Shot, dt: number): { events: Event[]; done: boolean } {
  const events: Event[] = []
  if (shot.growTo !== null) {
    shot.growT += dt
    const dur = Math.max(0.3, (shot.growTo - shot.growFrom) / GROW)
    const k = Math.min(1, shot.growT / dur)
    shot.r = shot.growFrom + (shot.growTo - shot.growFrom) * (k * k * (3 - 2 * k)) // (smooth at both ends)
    if (k >= 1) {
      shot.r = shot.growTo
      events.push({ type: 'settled', ball: { id: 0, x: shot.x, y: shot.y, r: shot.r, hue: shot.hue, hits: 0 } })
      return { events, done: true }
    }
    return { events, done: false }
  }
  // (small steps, so a fast bubble cannot pass through another)
  const n = Math.max(1, Math.ceil((Math.hypot(shot.vx, shot.vy) * dt) / (shot.r * 0.5)))
  const h = dt / n
  for (let i = 0; i < n; i++) {
    shot.x += shot.vx * h
    shot.y += shot.vy * h
    const k = Math.exp(-DRAG * h)
    shot.vx *= k
    shot.vy *= k
    if (shot.x < shot.r) ((shot.x = shot.r), (shot.vx = Math.abs(shot.vx)), events.push({ type: 'wall' }))
    else if (shot.x > WIDTH - shot.r) ((shot.x = WIDTH - shot.r), (shot.vx = -Math.abs(shot.vx)), events.push({ type: 'wall' }))
    if (shot.y < shot.r) ((shot.y = shot.r), (shot.vy = Math.abs(shot.vy)), events.push({ type: 'wall' }))
    for (const b of balls) {
      const dx = shot.x - b.x
      const dy = shot.y - b.y
      const d = Math.hypot(dx, dy)
      if (d >= shot.r + b.r || d === 0) continue
      const nx = dx / d
      const ny = dy / d
      const vn = shot.vx * nx + shot.vy * ny
      if (vn < 0) ((shot.vx -= 2 * vn * nx), (shot.vy -= 2 * vn * ny))
      shot.x = b.x + nx * (shot.r + b.r)
      shot.y = b.y + ny * (shot.r + b.r)
      strike(balls, b.id, events)
      break
    }
    if (shot.y + shot.r < world.line) shot.crossed = true
    else if (shot.crossed && shot.y + shot.r > world.line) {
      events.push({ type: 'lost' })
      return { events, done: true }
    }
    if (Math.hypot(shot.vx, shot.vy) < REST_SPEED) {
      if (!shot.crossed) {
        events.push({ type: 'fizzle' })
        return { events, done: true }
      }
      const fit = room(world, balls, shot.x, shot.y)
      if (fit < R0 * 0.45) {
        events.push({ type: 'fizzle' })
        return { events, done: true }
      }
      shot.vx = shot.vy = 0
      shot.growTo = Math.max(shot.r, fit)
      shot.growFrom = shot.r
      shot.growT = 0
      events.push({ type: 'rest' })
      return { events, done: false }
    }
  }
  return { events, done: false }
}
