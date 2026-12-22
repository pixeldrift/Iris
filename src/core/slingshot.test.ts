import { describe, expect, it } from 'vitest'
import { HITS, MAX_PULL, R0, room, rubberPull, step, strike, velocityFor, type Ball, type Event, type Shot, type World } from './slingshot'

const world: World = { h: 1600, line: 1300 }
const ball = (id: number, x: number, y: number, r = 60, hits = 0): Ball => ({ id, x, y, r, hue: 285, hits })
const shot = (x: number, y: number, vx: number, vy: number): Shot => ({ x, y, r: R0, vx, vy, hue: 40, crossed: false, growTo: null, growFrom: 0, growT: 0 })
const run = (balls: Ball[], s: Shot, seconds = 12) => {
  const events: Event[] = []
  for (let t = 0; t < seconds * 60; t++) {
    const r = step(world, balls, s, 1 / 60)
    events.push(...r.events)
    if (r.done) break
  }
  return events
}

describe('sling pop', () => {
  it('shoots opposite the pull', () => {
    const v = velocityFor(0, 200)
    expect(v.vx).toBeCloseTo(0)
    expect(v.vy).toBeLessThan(0)
    expect(velocityFor(-100, 0).vx).toBeGreaterThan(0)
  })
  it('the pull is like a rubber band: it gives less and less, and never reaches the limit', () => {
    const a = rubberPull(0, 20).len
    const b = rubberPull(0, 200).len - rubberPull(0, 180).len
    expect(a).toBeGreaterThan(18)
    expect(b).toBeLessThan(10)
    expect(rubberPull(0, 5000).len).toBeLessThan(MAX_PULL + 0.001)
    expect(rubberPull(30, 40).dx / rubberPull(30, 40).dy).toBeCloseTo(0.75)
  })
  it('a hit takes a point and bounces the shot; the fifth pops the bubble', () => {
    const balls = [ball(1, 500, 600)]
    const e = run(balls, shot(500, 1200, 0, -1600), 4)
    expect(e.some((x) => x.type === 'hit' && x.id === 1)).toBe(true)
    expect(balls[0].hits).toBe(1)
    const b = [ball(1, 500, 600, 60, HITS - 1)]
    const ev: Event[] = []
    strike(b, 1, ev)
    expect(b).toHaveLength(0)
    expect(ev).toContainEqual({ type: 'pop', id: 1, depth: 0 })
  })
  it('a pop gives the bubbles near it a point, and can chain', () => {
    const balls = [ball(1, 400, 500, 60, HITS - 1), ball(2, 530, 500, 60, HITS - 1), ball(3, 660, 500, 60, 0), ball(4, 900, 1000, 60, 0)]
    const ev: Event[] = []
    strike(balls, 1, ev)
    expect(balls.map((b) => b.id)).toEqual([3, 4]) // 1 popped, which popped 2
    expect(balls[0].hits).toBe(1) // 3 was next to 2
    expect(balls[1].hits).toBe(0) // 4 was far away
    expect(ev.filter((e) => e.type === 'pop').map((e) => (e as { depth: number }).depth)).toEqual([0, 1])
  })
  it('comes to rest above the line and swells until it touches something', () => {
    const balls = [ball(1, 800, 400, 80)]
    const s = shot(300, 1250, 0, -900)
    const e = run(balls, s, 10)
    expect(e.some((x) => x.type === 'rest')).toBe(true)
    const settled = e.find((x) => x.type === 'settled') as { ball: Ball } | undefined
    expect(settled).toBeTruthy()
    const b = settled!.ball
    expect(b.r).toBeGreaterThan(R0)
    expect(Math.hypot(b.x - 800, b.y - 400)).toBeGreaterThanOrEqual(b.r + 80)
    expect(b.y + b.r).toBeLessThanOrEqual(world.line)
  })
  it('a weak pull that never reaches the line just fizzles', () => {
    const e = run([], shot(500, 1400, 0, -100), 6)
    expect(e.some((x) => x.type === 'fizzle')).toBe(true)
  })
  it('a bubble that comes back below the line ends the game', () => {
    const e = run([], shot(500, 1000, 40, 300), 5) // (already above the line, heading down)
    const s = shot(500, 1000, 0, 500)
    s.crossed = true
    const e2 = run([], s, 5)
    expect(e2.some((x) => x.type === 'lost')).toBe(true)
    void e
  })
  it('room is limited by walls, the line and neighbours', () => {
    expect(room(world, [], 500, 100)).toBeLessThanOrEqual(100)
    expect(room(world, [ball(1, 500, 500, 100)], 500, 700)).toBeCloseTo(200 - 100, 0)
  })
})
