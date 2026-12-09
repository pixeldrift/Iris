import { describe, expect, it } from 'vitest'
import { K, WORLD, type ClusterPlacement } from './types'
import { MAX_COLS, MAX_ROWS, detent, minSizeOf, resizeCluster, settled, springStep, CURVE, curveFromRadius, radiusFromCurve, RADIUS, arrangeFor, ensureLayout, slotAt, FLAT_R, TASK_LIFT, withRadius, fromRadius, separate, repose, lookAt, moveCluster, moveTask, planeBasis, taskWorld, type LayoutInput } from './layout'
import type { SpatialLayoutData } from './types'

const empty: SpatialLayoutData = { clusters: {}, tasks: {} }
const input = (tasks: Record<string, string[]>, extra: Partial<LayoutInput> = {}): LayoutInput => {
  const ids = Object.keys(tasks)
  const all = ids.flatMap((c) => tasks[c])
  return {
    clusters: ids.map((id, i) => ({ id, parent: null, depth: 0, order: i })),
    tasks: ids.flatMap((c) => tasks[c].map((id) => ({ id, cluster: c }))),
    allTaskIds: new Set(all),
    allClusterIds: new Set(ids),
    ...extra,
  }
}
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

describe('spatial layout', () => {
  it('gives every cluster and task a place, with no two cards on top of each other', () => {
    const l = ensureLayout(empty, input({ school: ['a', 'b', 'c', 'd', 'e'], home: ['f', 'g'] }))
    expect(Object.keys(l.clusters).sort()).toEqual(['home', 'school'])
    const spots = Object.values(l.tasks).map((t) => taskWorld(t, l.clusters[t.c]))
    expect(spots).toHaveLength(7)
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) expect(dist(spots[i], spots[j])).toBeGreaterThan(0.5)
  })
  it('puts clusters on a ring around the viewer, facing the middle, the first ones straight ahead', () => {
    const l = ensureLayout(empty, input({ one: ['a'] }))
    const c = l.clusters.one
    expect(Math.hypot(c.x, c.z)).toBeCloseTo(80, 1)
    expect(c.z).toBeLessThan(0) // in front (down -Z)
    expect(Math.abs(c.x)).toBeLessThan(1)
    // facing the middle: the plane's normal points back toward the origin
    expect(Math.sin(c.ry) * c.x + Math.cos(c.ry) * c.z).toBeLessThan(0)
  })
  it('keeps every place when tasks are added, completed (hidden) or removed', () => {
    const first = ensureLayout(empty, input({ school: ['a', 'b', 'c'] }))
    const more = ensureLayout(first, input({ school: ['a', 'b', 'c', 'd'] }))
    for (const id of ['a', 'b', 'c']) expect(more.tasks[id]).toEqual(first.tasks[id])
    expect(more.tasks.d.slot).toBe(3)
    // b is hidden for now (completed, filtered out) but still exists: its place is kept
    const hidden = ensureLayout(more, input({ school: ['a', 'c', 'd'] }, { allTaskIds: new Set(['a', 'b', 'c', 'd']) }))
    expect(hidden.tasks.b).toEqual(first.tasks.b)
    // b is really gone: its slot is the first one a new task takes
    const gone = ensureLayout(hidden, input({ school: ['a', 'c', 'd', 'e'] }, { allTaskIds: new Set(['a', 'c', 'd', 'e']) }))
    expect(gone.tasks.b).toBeUndefined()
    expect(gone.tasks.e.slot).toBe(first.tasks.b.slot)
  })
  it('adds a new cluster beside the old ones without moving them', () => {
    const first = ensureLayout(empty, input({ school: ['a'], home: ['b'] }))
    const second = ensureLayout(first, input({ school: ['a'], home: ['b'], life: ['c'] }))
    expect(second.clusters.school).toEqual(first.clusters.school)
    expect(second.clusters.home).toEqual(first.clusters.home)
    // on the same row to the right if there is room, otherwise on a new row below
    const life = second.clusters.life
    expect(life.a > first.clusters.home.a || life.y < first.clusters.home.y).toBe(true)
  })
  it('links a subgroup to its group, on the same cylinder', () => {
    const inp = input({ school: ['a'], eng: ['b'] })
    inp.clusters = [
      { id: 'school', parent: null, depth: 0, order: 0 },
      { id: 'eng', parent: 'school', depth: 1, order: 1 },
    ]
    const l = ensureLayout(empty, inp)
    expect(l.clusters.eng.r).toBeCloseTo(l.clusters.school.r, 5)
    expect(l.clusters.eng.parent).toBe('school')
  })
  it('re-slots a task that moves to another group, and moves clusters and tasks by world position', () => {
    const first = ensureLayout(empty, input({ a: ['t'], b: ['u'] }))
    const moved = ensureLayout(first, input({ a: [], b: ['u', 't'] }))
    expect(moved.tasks.t.c).toBe('b')
    const c = first.clusters.a
    const c2 = moveCluster(c, [4, 1, -4])
    expect(c2.r).toBeCloseTo(c.r, 5) // (it stays pinned to the cylinder; only its direction and height change)
    expect(c2.a).toBeCloseTo(Math.PI / 4, 5)
    expect(c2.y).toBeCloseTo(1, 5)
    const t2 = moveTask(first.tasks.t, c2, taskWorld({ ...first.tasks.t, u: 0.7, v: -0.9 }, c2))
    expect(t2.u).toBeCloseTo(0.7, 5)
    expect(t2.v).toBeCloseTo(-0.9, 5)
    expect(lookAt(c2).yaw).toBeCloseTo(-Math.PI / 4, 5)
  })

  it('starts every group within a wide stretch straight ahead (70 degrees each side; none behind the viewer), on rows below when there are many', () => {
    const many: Record<string, string[]> = {}
    for (let i = 0; i < 12; i++) many[`g${i}`] = Array.from({ length: 1 + (i % 5) }, (_, k) => `t${i}-${k}`)
    const l = ensureLayout(empty, input(many))
    for (const c of Object.values(l.clusters)) {
      expect(Math.abs(c.a)).toBeLessThanOrEqual((Math.PI * 11) / 36 + 1e-6)
      expect(c.z).toBeLessThan(0) // in front
    }
    expect(Math.max(...Object.values(l.clusters).map((c) => c.tier ?? 0))).toBeGreaterThan(0)
  })
  it('never lets two groups (or their cards) overlap', () => {
    const many: Record<string, string[]> = {}
    for (let i = 0; i < 14; i++) many[`g${i}`] = Array.from({ length: 1 + ((i * 7) % 11) }, (_, k) => `t${i}-${k}`)
    const inp = input(many)
    // two of them are subgroups (nearer)
    inp.clusters = inp.clusters.map((c, i) => (i === 3 || i === 8 ? { ...c, parent: 'g0', depth: 1 } : c))
    const l = ensureLayout(empty, inp)
    const cellW = WORLD.cardW + WORLD.gap
    const cellH = WORLD.cardH + WORLD.gap
    const boxes = Object.entries(l.clusters).map(([id, c]) => {
      const n = many[id].length
      const rows = Math.ceil(n / c.cols)
      const half = (c.cols * cellW) / 2
      const tx = Math.cos(c.ry)
      const tz = -Math.sin(c.ry)
      return { id, ax: c.x - tx * half, az: c.z - tz * half, bx: c.x + tx * half, bz: c.z + tz * half, top: c.y + 0.5 * K, bottom: c.y - rows * cellH }
    })
    const ccw = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number) => (cz - az) * (bx - ax) > (bz - az) * (cx - ax)
    const cross = (p: (typeof boxes)[number], q: (typeof boxes)[number]) => ccw(p.ax, p.az, q.ax, q.az, q.bx, q.bz) !== ccw(p.bx, p.bz, q.ax, q.az, q.bx, q.bz) && ccw(p.ax, p.az, p.bx, p.bz, q.ax, q.az) !== ccw(p.ax, p.az, p.bx, p.bz, q.bx, q.bz)
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const verticalOverlap = boxes[i].top > boxes[j].bottom && boxes[j].top > boxes[i].bottom
        if (verticalOverlap) expect(cross(boxes[i], boxes[j])).toBe(false)
      }
  })
  it('adds a new group under the old ones when a row is full, without moving anything', () => {
    const base: Record<string, string[]> = { a: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'], b: ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'] }
    const first = ensureLayout(empty, input(base))
    const next = ensureLayout(first, input({ ...base, c: ['c1', 'c2'], d: ['d1'] }))
    for (const id of ['a', 'b']) expect(next.clusters[id]).toEqual(first.clusters[id])
    expect(Math.abs(next.clusters.c.a)).toBeLessThanOrEqual((Math.PI * 11) / 36 + 1e-6)
    expect(next.clusters.c.z).toBeLessThan(0)
  })

  it('stands each group upright facing the eye, so none is seen at a steep angle, and keeps its cards on that tilted plane', () => {
    const many: Record<string, string[]> = {}
    for (let i = 0; i < 9; i++) many[`g${i}`] = Array.from({ length: 4 }, (_, k) => `t${i}-${k}`)
    const l = ensureLayout(empty, input(many))
    for (const c of Object.values(l.clusters)) {
      const bs = planeBasis(c)
      const mid = [c.x - bs.up[0] * (c.half ?? 0), c.y - bs.up[1] * (c.half ?? 0), c.z - bs.up[2] * (c.half ?? 0)]
      const len = Math.hypot(mid[0], mid[1], mid[2])
      // the plane's normal points back at the viewer: the cosine between it and the way to the eye is nearly 1
      const facing = -(bs.normal[0] * mid[0] + bs.normal[1] * mid[1] + bs.normal[2] * mid[2]) / len
      expect(facing).toBeGreaterThan(0.8)
    }
    // a card's own place is on its plane
    for (const t of Object.values(l.tasks)) {
      const c = l.clusters[t.c]
      const w = taskWorld(t, c)
      const bs = planeBasis(c)
      const off = (w[0] - c.x) * bs.normal[0] + (w[1] - c.y) * bs.normal[1] + (w[2] - c.z) * bs.normal[2]
      expect(Math.abs(off - TASK_LIFT)).toBeLessThan(1e-6) // (a card stands a fixed little way in front of its group's box)
    }
  })
  it('bends the same layout to another radius without changing sizes or overlap, and back again', () => {
    const l = ensureLayout(empty, input({ a: ['a1', 'a2', 'a3'], b: ['b1', 'b2'], c: ['c1'] }))
    for (const r of [30, 80, 150]) {
      const v = withRadius(l, r)
      const back = fromRadius(v, r)
      for (const [id, c] of Object.entries(v.clusters)) {
        expect(c.r).toBe(r)
        expect(Math.hypot(c.x, c.z)).toBeCloseTo(r, 6)
        expect(back.clusters[id].a).toBeCloseTo(l.clusters[id].a, 9)
        // arc length (what the spacing is measured in) does not change
        expect(c.a * c.r).toBeCloseTo(l.clusters[id].a * l.clusters[id].r, 6)
        expect(c.rx ?? 0).toBe(0)
      }
    }
  })
  it('draws a tree like an org chart: each group is centred over its subgroups, on the row below it', () => {
    const l = ensureLayout(empty, {
      clusters: [
        { id: 'p', parent: null, depth: 0, order: 0 },
        { id: 'c1', parent: 'p', depth: 1, order: 1 },
        { id: 'c2', parent: 'p', depth: 1, order: 2 },
        { id: 'q', parent: null, depth: 0, order: 3 },
      ],
      tasks: ['p', 'c1', 'c2', 'q'].map((c) => ({ id: `t-${c}`, cluster: c })),
      allTaskIds: new Set(['t-p', 't-c1', 't-c2', 't-q']),
      allClusterIds: new Set(['p', 'c1', 'c2', 'q']),
    })
    const { p, c1, c2, q } = l.clusters
    expect(p.a).toBeCloseTo((c1.a + c2.a) / 2, 6)
    expect(c1.y).toBeLessThan(p.y)
    expect(c1.y).toBeCloseTo(c2.y, 6)
    expect(q.y).toBeCloseTo(p.y, 6)
  })
  it('pushes overlapping groups apart (the pinned one stays), and leaves ones that do not overlap alone', () => {
    const l = ensureLayout(empty, input({ a: ['a1', 'a2', 'a3'], b: ['b1', 'b2'], c: ['c1'] }))
    const A = l.clusters.a
    // drop b right on top of a
    const stacked: Record<string, ClusterPlacement> = { ...l.clusters, b: repose(l.clusters.b, A.a, A.y) }
    const apart = separate(stacked, new Set(['a']))
    expect(apart.a).toEqual(stacked.a) // (pinned)
    const gap = Math.hypot(apart.b.x - A.x, apart.b.y - A.y, apart.b.z - A.z)
    expect(gap).toBeGreaterThan(Math.hypot(stacked.b.x - A.x, stacked.b.y - A.y, stacked.b.z - A.z))
    // groups already apart are not moved
    const same = separate(l.clusters)
    for (const id of Object.keys(l.clusters)) expect(same[id]).toEqual(l.clusters[id])
  })
  it('lays groups out as a family tree: a subgroup is on the row below its group, near under it', () => {
    const inp = input({ school: ['a'], eng: ['b', 'c'], bio: ['d'], home: ['e'] })
    inp.clusters = [
      { id: 'school', parent: null, depth: 0, order: 0 },
      { id: 'eng', parent: 'school', depth: 1, order: 1 },
      { id: 'bio', parent: 'school', depth: 1, order: 2 },
      { id: 'home', parent: null, depth: 0, order: 3 },
    ]
    const l = ensureLayout(empty, inp)
    expect(l.clusters.eng.y).toBeLessThan(l.clusters.school.y)
    expect(l.clusters.bio.y).toBeLessThan(l.clusters.school.y)
    expect(l.clusters.home.y).toBeCloseTo(l.clusters.school.y, 6) // (top-level groups share the first row)
    // the two subgroups sit around the middle of their group
    const mid = (l.clusters.eng.a + l.clusters.bio.a) / 2
    expect(Math.abs(mid - l.clusters.school.a)).toBeLessThan(0.5)
  })
  it('a task pulled out floats where it was dropped and leaves its slot free; dropping it into a group slots it', () => {
    const first = ensureLayout(empty, input({ a: ['a1', 'a2'], b: ['b1'] }))
    const pulled = { ...first, tasks: { ...first.tasks, a1: { ...first.tasks.a1, free: { a: 0.3, y: 1 } } } }
    const again = ensureLayout(pulled, input({ a: ['a1', 'a2'], b: ['b1'] }))
    expect(again.tasks.a1.free).toEqual({ a: 0.3, y: 1 })
    const dropped = ensureLayout(again, input({ a: ['a2'], b: ['b1', 'a1'] })) // (a1 was dropped into b)
    expect(dropped.tasks.a1.c).toBe('b')
    expect(dropped.tasks.a1.free).toBeUndefined()
  })
})


import { linkGeometry } from './links'

describe('connector ribbons', () => {
  it('are finite, and every branch runs downhill from its group to its subgroup', () => {
    const l = ensureLayout(empty, {
      clusters: [
        { id: 'p', parent: null, depth: 0, order: 0 },
        { id: 'c', parent: 'p', depth: 1, order: 1 },
      ],
      tasks: [{ id: 't1', cluster: 'p' }, { id: 't2', cluster: 'c' }],
      allTaskIds: new Set(['t1', 't2']),
      allClusterIds: new Set(['p', 'c']),
    })
    const g = linkGeometry([{ id: 'p', parent: null, hue: 200 }, { id: 'c', parent: 'p', hue: 300 }], l.clusters)!
    expect(g.pos.length).toBeGreaterThan(0)
    expect(g.pos.every(Number.isFinite)).toBe(true)
    // the first ribbon vertices (the start) are higher than the last (the end)
    const ys = g.pos.filter((_, i) => i % 3 === 1)
    expect(ys[0]).toBeGreaterThan(ys[ys.length - 1])
    expect(linkGeometry([{ id: 'p', parent: null, hue: 200 }], l.clusters)).toBeNull() // (no subgroups: nothing to draw)
  })
})

import { FREE_GRID, GROUP_GRID, dropIntoSlot, nearestFreeSlot, snapFree, tidyClusters, tidyEverything } from './layout'

describe('keeping tidy', () => {
  it('snaps a group onto the grid and keeps it clear of the others (which are snapped too)', () => {
    const l = ensureLayout(empty, input({ a: ['a1', 'a2'], b: ['b1', 'b2'], c: ['c1'] }))
    const ids = Object.keys(l.clusters)
    const moved = { ...l.clusters, [ids[0]]: repose(l.clusters[ids[0]], l.clusters[ids[0]].a + 0.013, l.clusters[ids[0]].y + 0.4) }
    const out = tidyClusters(moved, new Set([ids[0]]))
    const c = out[ids[0]]
    expect(Math.abs(((c.a * c.r) / GROUP_GRID.x) % 1)).toBeLessThan(1e-6)
    expect(Math.abs((c.y / GROUP_GRID.y) % 1)).toBeLessThan(1e-6)
    // no overlap afterwards: separating again changes nothing
    const again = separate(out)
    for (const id of ids) expect(again[id].a).toBeCloseTo(out[id].a, 9)
  })
  it('finds the nearest free slot, skipping taken ones, and returns where it puts the card', () => {
    const cols = 2
    const n = nearestFreeSlot(new Set([0]), cols, slotAt(0, cols).u + 0.1, slotAt(0, cols).v) // wants slot 0, which is taken
    expect([1, 2]).toContain(n.slot)
    expect(n.u).toBeCloseTo(slotAt(n.slot, cols).u, 9)
    expect(nearestFreeSlot(new Set(), cols, slotAt(3, cols).u + 0.2, slotAt(3, cols).v - 0.2).slot).toBe(3)
  })
  it('drops into any slot of an expanded box, empty ones below the last card included', () => {
    const cols = 1
    const others = new Map([['a', 0], ['b', 1]])
    const p = slotAt(5, cols)
    expect(dropIntoSlot(others, cols, 6, p.u, p.v).slot).toBe(5) // (a box six rows tall, two cards: row 5 is a valid place)
  })
  it('pushes the cards under the slot it lands on down to make room, until a gap', () => {
    const cols = 1
    const others = new Map([['a', 0], ['b', 1], ['c', 2], ['d', 4]])
    const p = slotAt(1, cols)
    const hit = dropIntoSlot(others, cols, 6, p.u, p.v)
    expect(hit.slot).toBe(1)
    expect(hit.moves).toEqual({ b: 2, c: 3 }) // (d is past the gap at 3: it stays)
    expect(dropIntoSlot(others, cols, 6, slotAt(3, cols).u, slotAt(3, cols).v).moves).toEqual({})
  })
  it('snaps floating cards to the free grid', () => {
    const f = snapFree({ a: 0.1234, y: 3.3 })
    expect(Math.abs(((f.a * WORLD.ring) / FREE_GRID.x) % 1)).toBeLessThan(1e-6)
    expect(Math.abs((f.y / FREE_GRID.y) % 1)).toBeLessThan(1e-6)
  })
  it('tidies a whole layout: cards on slots, none doubled up, groups on the grid', () => {
    const l = ensureLayout(empty, input({ a: ['a1', 'a2', 'a3'], b: ['b1'] }))
    const mess = { ...l, tasks: Object.fromEntries(Object.entries(l.tasks).map(([id, t]) => [id, { ...t, u: t.u + 0.7, v: t.v - 0.5 }])) }
    const out = tidyEverything(mess)
    const seen = new Set<string>()
    for (const [id, t] of Object.entries(out.tasks)) {
      const key = `${t.c}:${t.slot}`
      expect(seen.has(key), id).toBe(false)
      seen.add(key)
      expect(t.u).toBeCloseTo(slotAt(t.slot, out.clusters[t.c].cols).u, 9)
    }
    for (const c of Object.values(out.clusters)) expect(Math.abs(((c.a * c.r) / GROUP_GRID.x) % 1) < 1e-6 || Math.abs(Math.abs(((c.a * c.r) / GROUP_GRID.x) % 1) - 1) < 1e-6).toBe(true)
  })
})

describe('a flat wall', () => {
  it('lays every group out in a straight line at one depth, facing ahead, and converts back exactly', () => {
    const l = ensureLayout(empty, input({ a: ['a1', 'a2'], b: ['b1'], c: ['c1', 'c2', 'c3'] }))
    const flat = withRadius(l, FLAT_R)
    for (const [id, c] of Object.entries(flat.clusters)) {
      expect(c.z).toBe(0)
      expect(c.ry).toBe(0)
      expect(c.x).toBeCloseTo(l.clusters[id].a * l.clusters[id].r, 6) // x is the arc length of the cylinder layout
    }
    const back = fromRadius(flat, FLAT_R)
    for (const id of Object.keys(l.clusters)) expect(back.clusters[id].a).toBeCloseTo(l.clusters[id].a, 9)
  })
  it('leaves tasks in no group loose on the wall: no box for them, a tray of places below the groups, and a dropped place is kept', () => {
    const base = input({ school: ['a', 'b'] })
    const inp: LayoutInput = { ...base, tasks: [...base.tasks, { id: 'x', cluster: 'none' }, { id: 'y', cluster: 'none' }, { id: 'z', cluster: 'none' }], allTaskIds: new Set(['a', 'b', 'x', 'y', 'z']), allClusterIds: new Set(['school', 'none']) }
    const l = ensureLayout(empty, inp)
    expect(Object.keys(l.clusters)).toEqual(['school']) // (there is no Unsorted box)
    const school = l.clusters.school
    for (const id of ['x', 'y', 'z']) {
      expect(l.tasks[id].c).toBe('none')
      expect(l.tasks[id].free).toBeTruthy()
      expect(l.tasks[id].free!.y).toBeLessThan(school.y - (school.rows ?? 1) * WORLD.cardH) // below the groups
    }
    // different places
    expect(new Set(['x', 'y', 'z'].map((id) => `${l.tasks[id].free!.a.toFixed(3)},${l.tasks[id].free!.y.toFixed(1)}`)).size).toBe(3)
    // one put somewhere by hand keeps its place when the layout is made again
    const moved = { ...l, tasks: { ...l.tasks, x: { ...l.tasks.x, free: { a: 0.4, y: 12 } } } }
    expect(ensureLayout(moved, inp).tasks.x.free).toEqual({ a: 0.4, y: 12 })
    // and one that was in a group and has been left loose (untagged) keeps where it was put
    const was = { ...l, tasks: { ...l.tasks, a: { ...l.tasks.a, c: 'school', free: { a: -0.2, y: 5 } } } }
    const after = ensureLayout(was, { ...inp, tasks: inp.tasks.map((t) => (t.id === 'a' ? { ...t, cluster: 'none' } : t)) })
    expect(after.tasks.a.c).toBe('none')
    expect(after.tasks.a.free).toEqual({ a: -0.2, y: 5 })
  })
  it('arranges the groups to suit the screen: tall for a portrait one, wide for a landscape one', () => {
    const many = input(Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`g${i}`, ['a', 'b', 'c', 'd'].map((x) => `${x}${i}`)])))
    const shape = (l: SpatialLayoutData) => {
      const cs = Object.values(l.clusters)
      const w = Math.max(...cs.map((c) => c.a * WORLD.ring)) - Math.min(...cs.map((c) => c.a * WORLD.ring))
      const h = Math.max(...cs.map((c) => c.y)) - Math.min(...cs.map((c) => c.y))
      return w / Math.max(1, h)
    }
    const base = ensureLayout(empty, many)
    const portrait = arrangeFor(base, many, 0.5)
    const landscape = arrangeFor(base, many, 2.2)
    expect(shape(portrait)).toBeLessThan(shape(landscape))
    // the same groups and the same cards inside them
    expect(Object.keys(portrait.clusters).sort()).toEqual(Object.keys(base.clusters).sort())
    for (const id of Object.keys(base.tasks)) expect(portrait.tasks[id].slot).toBe(base.tasks[id].slot)
  })
})

describe('clean up on a tall screen', () => {
  it('stacks subgroups under their group, so a family of groups fits a portrait screen', () => {
    const ids = ['a', 'a1', 'a2', 'a3', 'b', 'b1', 'b2', 'b3']
    const inp = input(Object.fromEntries(ids.map((id) => [id, [`${id}-t1`, `${id}-t2`]])), {
      clusters: ids.map((id, i) => ({ id, parent: id.length > 1 ? id[0] : null, depth: id.length > 1 ? 1 : 0, order: i })),
    })
    const box = (l: SpatialLayoutData) => {
      const cs = Object.values(l.clusters)
      return (Math.max(...cs.map((c) => c.a * WORLD.ring)) - Math.min(...cs.map((c) => c.a * WORLD.ring))) / Math.max(1, Math.max(...cs.map((c) => c.y)) - Math.min(...cs.map((c) => c.y)))
    }
    const tall = arrangeFor(empty, inp, 0.5)
    const wide = arrangeFor(empty, inp, 2.2)
    expect(box(tall)).toBeLessThan(1)
    expect(box(tall)).toBeLessThanOrEqual(box(wide))
    // a subgroup sits below its group, in the same column
    expect(tall.clusters.a1.y).toBeLessThan(tall.clusters.a.y)
  })
})

describe('the curve of the wall', () => {
  it('0 is flat, more wraps closer, and a radius survives the round trip', () => {
    expect(radiusFromCurve(0)).toBe(FLAT_R)
    expect(radiusFromCurve(100)).toBeCloseTo(RADIUS.min, 5)
    let last = Infinity
    for (let c = 3; c <= CURVE.max; c += 7) {
      const r = radiusFromCurve(c)
      expect(r).toBeLessThan(last)
      last = r
    }
    expect(Math.abs(radiusFromCurve(CURVE.auto) - RADIUS.start)).toBeLessThan(5) // (Automatic's bend is about the old usual radius)
    for (const r of [30, 60, 120, 240]) expect(Math.abs(radiusFromCurve(curveFromRadius(r)) - r) / r).toBeLessThan(0.07)
  })
})

describe('wrapTitle', () => {
  const g = { measureText: (t: string) => ({ width: t.length * 10 }) } as unknown as Pick<CanvasRenderingContext2D, 'measureText'>
  it('one line keeps what fits and ends in an ellipsis; more lines wrap, the last ending in one', async () => {
    const { wrapTitle } = await import('./cards')
    expect(wrapTitle(g, 'Read chapters 4–5 of Mrs Dalloway', 150, 1)).toEqual(['Read chapters…'])
    expect(wrapTitle(g, 'Short', 150, 1)).toEqual(['Short'])
    expect(wrapTitle(g, 'one two three four five six', 100, 2)).toEqual(['one two', 'three fou…'])
    expect(wrapTitle(g, 'one two three four five six', 100, 4)).toEqual(['one two', 'three four', 'five six'])
  })
})

describe('making a group bigger or smaller', () => {
  const base = () => ensureLayout({ clusters: {}, tasks: {} }, input({ g: ['a', 'b', 'c'], other: ['x'] }))
  const world = (l: ReturnType<typeof base>, id: string) => {
    const cp = l.clusters[l.tasks[id].c]
    return cp.a * cp.r + l.tasks[id].u // (where a card is across the wall, in world units)
  }
  it('gives more slots and keeps every card exactly where it was, whichever side grew', () => {
    const l0 = base()
    const cols0 = l0.clusters.g.cols
    for (const edge of ['right', 'left'] as const) {
      const l1 = resizeCluster(l0, 'g', cols0 + 1, l0.clusters.g.rows! + 2, edge)
      expect(l1.clusters.g.cols).toBe(cols0 + 1)
      expect(l1.clusters.g.rows).toBeGreaterThanOrEqual(l0.clusters.g.rows! + 2)
      for (const id of ['a', 'b', 'c']) expect(world(l1, id)).toBeCloseTo(world(l0, id), 5)
      // the slots are all distinct, and each card sits at its own slot's place
      expect(new Set(['a', 'b', 'c'].map((id) => l1.tasks[id].slot)).size).toBe(3)
    }
  })
  it('cannot go smaller than the cards need, nor bigger than allowed', () => {
    const l0 = resizeCluster(base(), 'g', 3, 4, 'right')
    expect(minSizeOf(l0, 'g').cols).toBeGreaterThanOrEqual(1)
    const tiny = resizeCluster(l0, 'g', 1, 1, 'right')
    const need = minSizeOf(l0, 'g')
    expect(tiny.clusters.g.cols).toBe(need.cols)
    expect(resizeCluster(base(), 'g', 99, 99).clusters.g.cols).toBe(MAX_COLS)
    expect(resizeCluster(base(), 'g', 99, 99).clusters.g.rows).toBe(MAX_ROWS)
  })
  it('the room asked for stays when the cards change, and a larger group pushes its neighbours clear', () => {
    const l1 = resizeCluster(base(), 'g', 3, 6, 'right')
    expect(l1.clusters.g.minRows).toBe(6)
    const again = ensureLayout(l1, input({ g: ['a', 'b', 'c'], other: ['x'] }))
    expect(again.clusters.g.rows).toBe(6)
    const a = l1.clusters.g
    const b = l1.clusters.other
    const gap = Math.abs(a.a * a.r - b.a * b.r)
    expect(gap).toBeGreaterThan(0)
  })
  it('the detent pulls the size toward the nearest whole one, stretching a little past it, and the spring settles', () => {
    expect(detent(2.0, 1, 4)).toEqual({ snap: 2, want: 2 })
    const near = detent(2.3, 1, 4)
    expect(near.snap).toBe(2)
    expect(near.want).toBeGreaterThan(2)
    expect(near.want).toBeLessThan(2.3) // (it follows, but less than the pointer does)
    expect(detent(2.6, 1, 4).snap).toBe(3)
    expect(detent(9, 1, 4).snap).toBe(4)
    expect(detent(-3, 2, 4).snap).toBe(2)
    let sp = { x: 2, v: 0 }
    for (let i = 0; i < 240; i++) sp = springStep(sp, 3, 1 / 60)
    expect(settled(sp, 3)).toBe(true)
  })
})
