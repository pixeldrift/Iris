// SpatialLayout: turns the task map (groups and their tasks) into places in 3D, and keeps those places steady. Pure, with no
// rendering and no sensors, so every renderer (touch, motion, camera, and later ARKit) reads the same layout.
//
// The picture: groups hang on one big, distant cylinder around the viewer, each leaning to face the eye. A subgroup sits on the row
// below its group (a family tree, top to bottom), and groups never overlap: when one is moved or grows, the others are pushed aside.

import { K, WORLD, type ClusterPlacement, type SpatialLayoutData, type TaskPlacement } from './types'

export interface LayoutCluster {
  id: string
  /** The parent group, when it is also shown. */
  parent: string | null
  /** Depth in the group tree (0 = top). */
  depth: number
  /** Order in the sidebar's tree (parents before children). */
  order: number
}
export interface LayoutTask {
  id: string
  cluster: string
}
export interface LayoutInput {
  clusters: LayoutCluster[]
  /** The tasks to show. */
  tasks: LayoutTask[]
  /** Every task that still exists (shown or not): a place is only given up when its task is really gone. */
  allTaskIds: ReadonlySet<string>
  allClusterIds: ReadonlySet<string>
}

export const colsFor = (n: number) => Math.max(1, Math.min(2, Math.ceil(Math.sqrt(Math.max(1, n) * 1.4))))
export const cellW = WORLD.cardW + WORLD.gap
export const cellH = WORLD.cardH + WORLD.gap
export const slotAt = (slot: number, cols: number) => ({ u: ((slot % cols) - (cols - 1) / 2) * cellW, v: -(Math.floor(slot / cols) + 1) * cellH })

/** Groups start in a wide, shallow wall within 55 degrees either side of straight ahead (110 in all), so nothing begins behind the viewer. */
export const START_SPAN = (Math.PI * 11) / 18
const MARGIN = 1.1 * K // clear space between neighbouring groups
const TIER_HEAD = 2.3 * K // a group's name, and the gap above its cards

/** How big a group's grid can be made by hand, in slots. */
export const MAX_COLS = 4
export const MAX_ROWS = 12

const widthOf = (cols: number) => cols * cellW + MARGIN
const heightOf = (rows: number) => rows * cellH + TIER_HEAD

/** A group's plane stands upright, facing the eye across (a gentle wall, not rolled over). */
export function tilt(c: ClusterPlacement): ClusterPlacement {
  const mid = c.y - (c.half ?? 0)
  // leaning most of the way to face the eye keeps text from being seen at a steep angle without every pane looking rolled over
  void mid
  return { ...c, rx: 0 }
}

/**
 * A radius this large means a flat wall, not a cylinder (the Wall mode): positions run along a straight line (x is the arc length) and
 * every group faces straight ahead, at the same depth, instead of curving round the viewer.
 */
export const FLAT_R = 1e6
export const isFlat = (r: number) => r >= FLAT_R

/** The same group at another angle on the cylinder and height (its other numbers follow). */
export function repose(c: ClusterPlacement, a: number, y: number): ClusterPlacement {
  if (isFlat(c.r)) return tilt({ ...c, a, y, x: a * c.r, z: 0, ry: 0 })
  return tilt({ ...c, a, y, x: c.r * Math.sin(a), z: -c.r * Math.cos(a), ry: -a })
}

function place(a: number, r: number, cols: number, rows: number, top: number, parent: string | null, tier: number, depth: number): ClusterPlacement {
  return tilt({ x: r * Math.sin(a), y: top, z: -r * Math.cos(a), ry: -a, a, r, cols, parent, tier, depth, rows, half: (rows * cellH) / 2 })
}

/** The rectangle a group takes up on the cylinder (unrolled flat): across (arc length) and up/down, centred on its cards and name. */
function rectOf(c: ClusterPlacement) {
  const s = c.scale ?? 1
  const rows = c.rows ?? 1
  const w = (c.cols * cellW + MARGIN) * s
  const h = (rows * cellH + 1.1 * K + MARGIN * 0.6) * s
  return { cx: c.a * c.r, cy: c.y - (rows * cellH * s) / 2 + 0.3 * K * s, hw: w / 2, hh: h / 2 }
}

/**
 * Push overlapping groups apart. `pinned` ones stay where they are (the one being carried; or, when placing new groups, all the old
 * ones) and the rest give way along whichever way takes the least pushing. Groups that do not overlap are not touched at all.
 */
export function separate(clusters: Record<string, ClusterPlacement>, pinned: ReadonlySet<string> = new Set(), iterations = 24): Record<string, ClusterPlacement> {
  const out: Record<string, ClusterPlacement> = { ...clusters }
  const ids = Object.keys(out)
  const moved = new Set<string>()
  for (let it = 0; it < iterations; it++) {
    let any = false
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const A = out[ids[i]]
        const B = out[ids[j]]
        const ra = rectOf(A)
        const rb = rectOf(B)
        const dx = rb.cx - ra.cx
        const dy = rb.cy - ra.cy
        const ox = ra.hw + rb.hw - Math.abs(dx)
        const oy = ra.hh + rb.hh - Math.abs(dy)
        if (ox <= 1e-4 * K || oy <= 1e-4 * K) continue // (touching is not overlapping)
        any = true
        const pa = pinned.has(ids[i])
        const pb = pinned.has(ids[j])
        if (pa && pb) continue
        const shareA = pa ? 0 : pb ? 1 : 0.5
        const shareB = pb ? 0 : pa ? 1 : 0.5
        // the least pushing: sideways when that is shorter, otherwise up or down (a little extra so they stop touching)
        if (ox < oy * 1.4) {
          const push = (ox + 0.05 * K) * (dx >= 0 ? 1 : -1)
          out[ids[i]] = repose(A, A.a - (push * shareA) / A.r, A.y)
          out[ids[j]] = repose(B, B.a + (push * shareB) / B.r, B.y)
        } else {
          const push = (oy + 0.05 * K) * (dy >= 0 ? 1 : -1)
          out[ids[i]] = repose(A, A.a, A.y - push * shareA)
          out[ids[j]] = repose(B, B.a, B.y + push * shareB)
        }
        moved.add(ids[i])
        moved.add(ids[j])
      }
    if (!any) break
  }
  return out
}

/**
 * Give every shown cluster and task a place. Anything that already has one keeps it (so adding, completing or removing things
 * never moves what is left, unless a group that grew now overlaps its neighbour, which is then pushed aside). New groups are laid out
 * as a family tree: top-level groups along the first row, each subgroup on the row below its group, centred under it where there is
 * room, within a wide stretch straight ahead (never behind the viewer). New tasks take the first free slot in their group's grid.
 */
/** The cluster id of a task that is in no group: it is not in a box, it sits on the wall wherever it was put. */
export const LOOSE = 'none'

export function ensureLayout(prev: SpatialLayoutData, input: LayoutInput, opts: { span?: number; stack?: boolean } = {}): SpatialLayoutData {
  let clusters: Record<string, ClusterPlacement> = {}
  const tasks: Record<string, TaskPlacement> = {}
  // places are kept for anything that still exists, shown or not (hidden for now, or filtered out)
  for (const [id, p] of Object.entries(prev.clusters)) if (input.allClusterIds.has(id)) clusters[id] = p
  for (const [id, p] of Object.entries(prev.tasks)) if (input.allTaskIds.has(id)) tasks[id] = p
  // anything in no group is not in a box: it is on the wall where it was put (a place below the groups for any with none yet, below)
  delete clusters[LOOSE]
  const loose = input.tasks.filter((t) => t.cluster === LOOSE)
  for (const t of loose) {
    const own = tasks[t.id]
    if (own?.free) tasks[t.id] = { ...own, c: LOOSE }
    else delete tasks[t.id]
  }

  // the tasks that live in each group's grid (a task pulled out and floating does not take a slot)
  const inGrid = new Map<string, LayoutTask[]>()
  for (const t of input.tasks) {
    if (t.cluster === LOOSE) continue
    const own = tasks[t.id]
    if (own?.free && own.c === t.cluster) continue
    inGrid.set(t.cluster, [...(inGrid.get(t.cluster) ?? []), t])
  }
  // (a group is as many rows tall as its cards need: by count, or by the lowest slot one has been tidied into)
  const rowsOf = (id: string, cols: number) => {
    const lowest = (inGrid.get(id) ?? []).reduce((m, t) => Math.max(m, Math.floor((tasks[t.id]?.slot ?? 0) / cols) + 1), 0)
    return Math.max(1, Math.ceil((inGrid.get(id)?.length ?? 1) / cols), lowest)
  }

  const fresh = input.clusters.filter((c) => !clusters[c.id]).sort((a, b) => a.order - b.order)
  if (fresh.length) {
    const had = Object.entries(clusters)
    const sized = fresh.map((c) => {
      const cols = colsFor(inGrid.get(c.id)?.length ?? 1)
      return { c, cols, rows: rowsOf(c.id, cols), r: WORLD.ring, span: widthOf(cols) / WORLD.ring }
    })
    if (!had.length) {
      // a brand-new layout, drawn like an org chart: each group centred over its subgroups, which sit on the row below it. Top-level
      // groups go side by side across the stretch ahead; when they would run past it, the next ones start a new band underneath.
      const arc = (opts.span ?? START_SPAN) * WORLD.ring // (how wide a band of top-level groups may be before the next band starts under it)
      const byId = new Map(sized.map((s) => [s.c.id, s]))
      const kids = new Map<string, typeof sized>()
      const roots: typeof sized = []
      for (const s of sized) {
        const par = s.c.parent && byId.has(s.c.parent) ? s.c.parent : null
        if (par) kids.set(par, [...(kids.get(par) ?? []), s])
        else roots.push(s)
      }
      // (stacked: a group's subgroups go in a column under it instead of side by side, which is narrower and taller: for portrait screens)
      const stack = !!opts.stack
      const width = (s: (typeof sized)[number]): number =>
        stack ? Math.max(widthOf(s.cols), ...(kids.get(s.c.id) ?? []).map(width)) : Math.max(widthOf(s.cols), (kids.get(s.c.id) ?? []).reduce((t, k) => t + width(k), 0))
      const bands: (typeof sized)[] = []
      let band: typeof sized = []
      let used = 0
      for (const r of roots) {
        const w = width(r)
        if (band.length && used + w > arc) {
          bands.push(band)
          band = []
          used = 0
        }
        band.push(r)
        used += w
      }
      if (band.length) bands.push(band)
      // rows: every group at the same depth in a band shares a row, as tall as its tallest
      type Spot = { s: (typeof sized)[number]; x: number; level: number; col: number; yOff?: number }
      const spots: Spot[][] = []
      const levelH: number[][] = []
      for (const roots of bands) {
        const list: Spot[] = []
        const total = roots.reduce((t, r) => t + width(r), 0)
        let rootAt = 0
        let down = 0
        const layStack = (s: (typeof sized)[number], left: number, w: number) => {
          list.push({ s, x: left + w / 2, level: down++, col: rootAt })
          for (const k of kids.get(s.c.id) ?? []) layStack(k, left, w)
        }
        const lay = (s: (typeof sized)[number], left: number, level: number) => {
          const w = width(s)
          if (stack) return layStack(s, left, w)
          list.push({ s, x: left + w / 2, level, col: rootAt })
          let at = left + (w - (kids.get(s.c.id) ?? []).reduce((t, k) => t + width(k), 0)) / 2
          for (const k of kids.get(s.c.id) ?? []) {
            lay(k, at, level + 1)
            at += width(k)
          }
        }
        let at = -total / 2
        for (const r of roots) {
          down = 0
          lay(r, at, 0)
          rootAt++
          at += width(r)
        }
        const hs: number[] = []
        if (stack) {
          // each column runs down on its own; the band is as tall as its tallest column
          const used = new Map<number, number>()
          for (const sp of list) {
            sp.yOff = used.get(sp.col) ?? 0
            used.set(sp.col, sp.yOff + heightOf(sp.s.rows))
          }
          hs[0] = Math.max(...used.values())
        } else for (const sp of list) hs[sp.level] = Math.max(hs[sp.level] ?? 0, heightOf(sp.s.rows))
        spots.push(list)
        levelH.push(hs)
      }
      const GAP = 0.6 * K
      const totalH = levelH.reduce((t, hs) => t + hs.reduce((a, b) => a + b, 0), 0) + GAP * (bands.length - 1)
      let y = totalH / 2 + 0.6 * K
      let tier = 0
      bands.forEach((_, bi) => {
        const rowY: number[] = []
        levelH[bi].forEach((h, lv) => {
          rowY[lv] = y
          y -= h
        })
        for (const sp of spots[bi]) clusters[sp.s.c.id] = place(sp.x / WORLD.ring, sp.s.r, sp.s.cols, sp.s.rows, sp.yOff !== undefined ? rowY[0] - sp.yOff : rowY[sp.level], sp.s.c.parent, tier + sp.level, sp.s.c.depth)
        tier += stack ? Math.max(...spots[bi].map((sp) => sp.level + 1)) : levelH[bi].length
        y -= GAP
      })
    } else {
      // later groups: on the row of their depth if there is one, else a new row under everything; under their group where possible
      const placedNow = new Set<string>()
      for (const s of sized) {
        const sameDepth = had.filter(([, p]) => (p.depth ?? 0) === s.c.depth)
        const lowest = Math.min(...had.map(([, p]) => p.y - heightOf(p.rows ?? 1)))
        const tierOf = sameDepth.length ? (sameDepth[0][1].tier ?? 0) : Math.max(...had.map(([, p]) => p.tier ?? 0)) + 1
        const topY = sameDepth.length ? Math.max(...sameDepth.map(([, p]) => p.y)) : lowest
        const parentA = s.c.parent ? clusters[s.c.parent]?.a : undefined
        const rowEnd = sameDepth.length ? Math.max(...sameDepth.map(([, p]) => p.a + widthOf(p.cols) / (2 * p.r))) : -START_SPAN / 2
        const a = parentA ?? rowEnd + s.span / 2
        clusters[s.c.id] = place(a, s.r, s.cols, s.rows, topY, s.c.parent, tierOf, s.c.depth)
        placedNow.add(s.c.id)
      }
      // anything new that landed on something is pushed clear; the old ones stay where they are
      clusters = separate(clusters, new Set(Object.keys(clusters).filter((id) => !placedNow.has(id))))
    }
  }
  // the group tree and the size of each grid follow the tasks
  let grew = false
  for (const c of input.clusters) {
    const cur = clusters[c.id]
    if (!cur) continue
    const rows = Math.max(rowsOf(c.id, cur.cols), cur.minRows ?? 1)
    if (rows !== cur.rows || cur.parent !== c.parent || cur.depth !== c.depth) {
      clusters[c.id] = tilt({ ...cur, rows, half: (rows * cellH) / 2, parent: c.parent, depth: c.depth })
      if (rows !== cur.rows) grew = true
    }
  }
  if (grew) clusters = separate(clusters)

  // new tasks: the first free slot in their cluster's grid
  const slotsTaken = new Map<string, Set<number>>()
  for (const [id, p] of Object.entries(tasks)) if (input.allTaskIds.has(id) && !p.free) slotsTaken.set(p.c, (slotsTaken.get(p.c) ?? new Set()).add(p.slot))
  for (const t of input.tasks) {
    if (t.cluster === LOOSE) continue
    const have = tasks[t.id]
    if (have && have.c === t.cluster) continue
    if (have && !have.free) slotsTaken.get(have.c)?.delete(have.slot) // moved to another group: its old slot is free
    const cl = clusters[t.cluster]
    if (!cl) continue
    const used = slotsTaken.get(t.cluster) ?? new Set<number>()
    let slot = 0
    while (used.has(slot)) slot++
    used.add(slot)
    slotsTaken.set(t.cluster, used)
    const { u, v } = slotAt(slot, cl.cols)
    tasks[t.id] = { c: t.cluster, u, v, dz: 0, slot }
  }
  // loose tasks with no place yet: a tray under the groups, left to right, wrapping, skipping any spot already taken
  const unplaced = loose.filter((t) => !tasks[t.id])
  if (unplaced.length) {
    const real = Object.values(clusters)
    const bottom = real.length ? Math.min(...real.map((c) => c.y - heightOf(c.rows ?? 1))) : 0
    const left = real.length ? Math.min(...real.map((c) => c.a - widthOf(c.cols) / (2 * c.r))) : -START_SPAN / 2
    const right = real.length ? Math.max(...real.map((c) => c.a + widthOf(c.cols) / (2 * c.r))) : START_SPAN / 2
    const step = FREE_GRID.x / WORLD.ring
    const perRow = Math.max(3, Math.floor((right - left) / step))
    const key = (f: { a: number; y: number }) => `${Math.round(f.a / step)},${Math.round(f.y / FREE_GRID.y)}`
    const taken = new Set(Object.values(tasks).filter((p) => p.free).map((p) => key(p.free!)))
    let n = 0
    for (const t of unplaced) {
      let f = { a: left, y: bottom - 1.4 * K }
      for (;;) {
        f = { a: left + (n % perRow) * step, y: bottom - 1.4 * K - Math.floor(n / perRow) * FREE_GRID.y }
        n++
        if (!taken.has(key(f))) break
      }
      taken.add(key(f))
      tasks[t.id] = { c: LOOSE, u: 0, v: 0, dz: 0, slot: 0, free: f }
    }
  }
  return { clusters, tasks }
}

/**
 * Lay the groups out again to suit the screen: wide for a landscape screen, tall for a portrait one. The same family-tree layout is made
 * with several widths for its bands, and the one whose overall shape is closest to the screen's (`aspect`, width over height) is kept.
 * Cards keep their places inside their groups; loose cards a group now sits on go back to the tray under the groups.
 */
export function arrangeFor(prev: SpatialLayoutData, input: LayoutInput, aspect: number): SpatialLayoutData {
  const ring = WORLD.ring
  // how big everything can be drawn on this screen (width over height is `aspect`): the groups, and the loose cards in their tray, all in view
  const fit = (l: SpatialLayoutData) => {
    const cs = Object.values(l.clusters)
    if (!cs.length) return null
    let left = Math.min(...cs.map((c) => c.a * ring - widthOf(c.cols) / 2))
    let right = Math.max(...cs.map((c) => c.a * ring + widthOf(c.cols) / 2))
    let top = Math.max(...cs.map((c) => c.y + 1.2 * K))
    let bottom = Math.min(...cs.map((c) => c.y - heightOf(c.rows ?? 1)))
    for (const t of Object.values(l.tasks)) {
      if (!t.free || t.c !== LOOSE) continue
      left = Math.min(left, t.free.a * ring - cellW / 2)
      right = Math.max(right, t.free.a * ring + cellW / 2)
      top = Math.max(top, t.free.y + cellH / 2)
      bottom = Math.min(bottom, t.free.y - cellH / 2)
    }
    return Math.min(Math.max(0.2, aspect) / Math.max(1, right - left), 1 / Math.max(1, top - bottom))
  }
  const from = { clusters: {}, tasks: prev.tasks }
  let best: { l: SpatialLayoutData; scale: number } | null = null
  // the family tree (subgroups side by side under their group) and the column way (stacked under it), each with several band widths:
  // the one that can be drawn biggest on this screen is kept
  for (const stack of [false, true])
    for (const span of [0.3, 0.5, 0.7, 0.9, 1.2, 1.6, 2, 2.6, 3.2, 4, 5, 6.5, 8]) {
      const l = ensureLayout(from, input, { span, stack })
      const scale = fit(l)
      if (scale === null) return l
      if (!best || scale > best.scale * 1.0001) best = { l, scale }
    }
  const laid = best!.l
  // loose cards that now lie on a group go back to the tray (a place is made for them again)
  const tasks: Record<string, TaskPlacement> = { ...laid.tasks }
  for (const [id, t] of Object.entries(tasks)) {
    if (!t.free || t.c !== LOOSE) continue
    const x = t.free.a * ring
    const onGroup = Object.values(laid.clusters).some((c) => Math.abs(x - c.a * ring) < (widthOf(c.cols) + cellW) / 2 && t.free!.y < c.y + 1.2 * K + cellH / 2 && t.free!.y > c.y - heightOf(c.rows ?? 1) - cellH / 2)
    if (onGroup) delete tasks[id]
  }
  return ensureLayout({ clusters: laid.clusters, tasks }, input)
}

export type Vec3 = [number, number, number]

/** The directions of a group's plane in the world: across, up the card face, and out toward the viewer. */
export function planeBasis(c: Pick<ClusterPlacement, 'ry' | 'rx'>): { right: Vec3; up: Vec3; normal: Vec3 } {
  const th = c.rx ?? 0
  const sy = Math.sin(c.ry)
  const cy = Math.cos(c.ry)
  const st = Math.sin(th)
  const ct = Math.cos(th)
  // the rotation is the turn about the vertical (ry) applied after the tilt (rx): the plane's own axes are carried along
  return { right: [cy, 0, -sy], up: [st * sy, ct, st * cy], normal: [ct * sy, -st, ct * cy] }
}

/** How far a card stands in front of its group's box. */
export const TASK_LIFT = 0.28 * K

/** Where a task is in the world: its cluster's place, then across and down (and out) in the cluster's own plane. */
export function taskWorld(t: TaskPlacement, c: ClusterPlacement): Vec3 {
  const { right, up, normal } = planeBasis(c)
  const s = c.scale ?? 1
  // (cards stand a little in front of their group's box, so it reads as a surface with things on it, and moving the view shows a little parallax)
  const [u, v, d] = [t.u * s, t.v * s, (t.dz + TASK_LIFT) * s]
  return [c.x + right[0] * u + up[0] * v + normal[0] * d, c.y + right[1] * u + up[1] * v + normal[1] * d, c.z + right[2] * u + up[2] * v + normal[2] * d]
}

/** A task pulled out of its group floats on the cylinder, a little in front of the groups; this is where, and how it faces. */
export function freePose(t: TaskPlacement, radius: number = WORLD.ring): { pos: Vec3; ry: number; rx: number } | null {
  if (!t.free) return null
  // (on a flat wall a floating card hangs a little in front of the groups)
  if (isFlat(radius)) return { pos: [t.free.a * radius, t.free.y, 0.7 * K], ry: 0, rx: 0 }
  const r = radius * 0.94
  return { pos: [r * Math.sin(t.free.a), t.free.y, -r * Math.cos(t.free.a)], ry: -t.free.a, rx: Math.atan2(t.free.y, r) }
}
/** The angle and height on the cylinder of a point in the world (where a dropped task floats). */
export const onCylinder = (p: Vec3, radius: number = WORLD.ring): { a: number; y: number } => (isFlat(radius) ? { a: p[0] / radius, y: p[1] } : { a: Math.atan2(p[0], -p[2]), y: p[1] })

/** Move a cluster (and so everything in it) to a world position: its place on the cylinder follows, and it keeps facing the eye. */
export function moveCluster(c: ClusterPlacement, to: Vec3): ClusterPlacement {
  if (isFlat(c.r)) return repose(c, to[0] / c.r, to[1])
  return repose(c, Math.atan2(to[0], -to[2]), to[1])
}

/** Move a task within its cluster: `world` is turned back into the cluster's own across/down. */
export function moveTask(t: TaskPlacement, c: ClusterPlacement, world: Vec3): TaskPlacement {
  const { right, up } = planeBasis(c)
  const s = c.scale ?? 1
  const d: Vec3 = [world[0] - c.x, world[1] - c.y, world[2] - c.z]
  return { ...t, u: (d[0] * right[0] + d[1] * right[1] + d[2] * right[2]) / s, v: (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / s }
}

/** Where, in a cluster's own plane, a world point falls (across, down); and whether that is on its pane. */
export function localIn(c: ClusterPlacement, world: Vec3): { u: number; v: number } {
  const { right, up } = planeBasis(c)
  const s = c.scale ?? 1
  const d: Vec3 = [world[0] - c.x, world[1] - c.y, world[2] - c.z]
  return { u: (d[0] * right[0] + d[1] * right[1] + d[2] * right[2]) / s, v: (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / s }
}
/** The pane of a cluster, in its own units: across from `u0` to `u1`, down from `v1` (top) to `v0`. */
export function paneOf(c: ClusterPlacement): { u0: number; u1: number; v0: number; v1: number } {
  const w = (c.cols * cellW + MARGIN * 0.5) / 2
  const rows = c.rows ?? 1
  return { u0: -w, u1: w, v0: -(rows * cellH + 0.4 * K), v1: -0.3 * K }
}

/** The heading (radians) and height to look at to face a cluster (its middle). */
export const lookAt = (c: ClusterPlacement): { yaw: number; pitch: number } => ({ yaw: -c.a, pitch: Math.atan2(c.y - (c.half ?? 0) * (c.scale ?? 1), Math.hypot(c.x, c.z)) })


/**
 * The cylinder's radius is a surface to hang the layout on: sizes and arc-length spacing stay the same, so a smaller radius only curls
 * the wall around you more and a larger one flattens it. The stored layout is always at the reference radius; these convert both ways.
 */
export function withRadius(l: SpatialLayoutData, r: number): SpatialLayoutData {
  if (Math.abs(r - WORLD.ring) < 1e-9) return l
  const k = WORLD.ring / r
  const clusters: Record<string, ClusterPlacement> = {}
  for (const [id, c] of Object.entries(l.clusters)) clusters[id] = repose({ ...c, r }, c.a * k, c.y)
  const tasks: Record<string, TaskPlacement> = {}
  for (const [id, t] of Object.entries(l.tasks)) tasks[id] = t.free ? { ...t, free: { a: t.free.a * k, y: t.free.y } } : t
  return { clusters, tasks }
}
export function fromRadius(l: SpatialLayoutData, r: number): SpatialLayoutData {
  if (Math.abs(r - WORLD.ring) < 1e-9) return l
  const k = r / WORLD.ring
  const clusters: Record<string, ClusterPlacement> = {}
  for (const [id, c] of Object.entries(l.clusters)) clusters[id] = repose({ ...c, r: WORLD.ring }, c.a * k, c.y)
  const tasks: Record<string, TaskPlacement> = {}
  for (const [id, t] of Object.entries(l.tasks)) tasks[id] = t.free ? { ...t, free: { a: t.free.a * k, y: t.free.y } } : t
  return { clusters, tasks }
}
/** The radius the testing slider offers (the default is the reference radius). */
export const RADIUS = { start: 200, min: 25, max: 250 }

/**
 * How curved the wall is, as the person sees it: 0 is flat, 100 wraps right round you. `null` (Automatic) is flat while the camera holds a
 * surface (cards stuck to something real look right flat) and the usual gentle curve otherwise (with only a compass and gyro you turn on the
 * spot, so a wall curved round you keeps cards facing you instead of slanting away at the sides).
 */
export const CURVE = { auto: 12, max: 100 }
export function radiusFromCurve(pct: number): number {
  if (pct <= 2) return FLAT_R
  return RADIUS.max * Math.pow(RADIUS.min / RADIUS.max, (Math.min(pct, CURVE.max) - 2) / 98)
}
/** The curve (0..100) that gives a radius (for what was saved as a radius). */
export const curveFromRadius = (r: number) => Math.round(2 + (98 * Math.log(Math.min(RADIUS.max, Math.max(RADIUS.min, r)) / RADIUS.max)) / Math.log(RADIUS.min / RADIUS.max))


/* ---------- keeping tidy: a grid to snap to ---------- */

/** The grid groups snap to: half a card across (arc length) and one card row down, so groups line up with each other. */
export const GROUP_GRID = { x: cellW / 2, y: cellH }
/** The grid a floating card snaps to. */
export const FREE_GRID = { x: cellW, y: 1.45 * cellH } // (a loose card has the room a slot in a group has, and a little gap, in both directions)

/** A group moved to the nearest spot on the grid. */
export function snapCluster(c: ClusterPlacement): ClusterPlacement {
  return repose(c, (Math.round((c.a * c.r) / GROUP_GRID.x) * GROUP_GRID.x) / c.r, Math.round(c.y / GROUP_GRID.y) * GROUP_GRID.y)
}

/**
 * Snap the groups in `moved` to the grid, then let the others make room (the moved ones stay put). Whatever was pushed aside is snapped
 * too, so the whole layout stays on the grid, and made room for again, a few times over. Groups that were not touched are left alone.
 */
export function tidyClusters(clusters: Record<string, ClusterPlacement>, moved: ReadonlySet<string>): Record<string, ClusterPlacement> {
  let out = { ...clusters }
  for (const id of moved) if (out[id]) out[id] = snapCluster(out[id])
  let pinned = new Set(moved)
  for (let pass = 0; pass < 4; pass++) {
    const next = separate(out, pinned)
    const pushed = Object.keys(next).filter((id) => !pinned.has(id) && (next[id].a !== out[id].a || next[id].y !== out[id].y))
    out = next
    if (!pushed.length) break
    for (const id of pushed) out[id] = snapCluster(out[id])
    pinned = new Set([...pinned, ...pushed])
  }
  // (groups never overlap, even if that leaves one a little off the grid)
  return separate(out, moved)
}

/**
 * The slot of a group's grid nearest to where a card was let go (`u`, `v` in the group's own plane), skipping slots taken by other cards.
 * Slots run along each row (columns 0..cols-1) and then down. Returns the slot and where it puts the card.
 */
export function nearestFreeSlot(taken: ReadonlySet<number>, cols: number, u: number, v: number): { slot: number; u: number; v: number } {
  const wantCol = u / cellW + (cols - 1) / 2
  const wantRow = -v / cellH - 1
  let best = { slot: 0, d: Infinity }
  const rows = Math.max(3, Math.ceil((taken.size + 1) / cols) + 2)
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const slot = row * cols + col
      if (taken.has(slot)) continue
      const d = Math.hypot(col - wantCol, row - wantRow)
      if (d < best.d - 1e-9) best = { slot, d }
    }
  return { slot: best.slot, ...slotAt(best.slot, cols) }
}

/**
 * Where a card let go in a group's box goes, like dropping a row into a list: the slot it was let go over (any slot of the box, empty
 * ones below the last card included, and one row more than the box has). If another card is in that slot it is pushed down a row to make
 * room, and so is whatever is under it, until the push reaches an empty slot. `others` is every other card's slot, by id.
 * Returns the slot and where it puts the card, and the new slot of each card that was pushed.
 */
export function dropIntoSlot(others: ReadonlyMap<string, number>, cols: number, rows: number, u: number, v: number): { slot: number; u: number; v: number; moves: Record<string, number> } {
  const lowest = [...others.values()].reduce((m, s) => Math.max(m, Math.floor(s / cols) + 1), 0)
  const maxRow = Math.max(rows, lowest + 1, Math.ceil((others.size + 1) / cols)) - 1
  const col = Math.max(0, Math.min(cols - 1, Math.round(u / cellW + (cols - 1) / 2)))
  const row = Math.max(0, Math.min(maxRow, Math.round(-v / cellH - 1)))
  const slot = row * cols + col
  const at = new Map<number, string>()
  for (const [id, s] of others) at.set(s, id)
  const moves: Record<string, number> = {}
  for (let s = slot; at.has(s); s += cols) moves[at.get(s)!] = s + cols
  return { slot, ...slotAt(slot, cols), moves }
}

/** A floating card snapped to the nearest spot of the free grid (angle in radians at the reference radius, height in world units). */
export function snapFree(f: { a: number; y: number }): { a: number; y: number } {
  return { a: (Math.round((f.a * WORLD.ring) / FREE_GRID.x) * FREE_GRID.x) / WORLD.ring, y: Math.round(f.y / FREE_GRID.y) * FREE_GRID.y }
}

/**
 * Put everything on the grid: every card of every group into a slot (those off the grid go to the nearest free one), floating cards and
 * groups onto their grids. Used when "keep tidy" is turned on.
 */
export function tidyEverything(l: SpatialLayoutData): SpatialLayoutData {
  const tasks: Record<string, TaskPlacement> = { ...l.tasks }
  const byGroup = new Map<string, string[]>()
  for (const [id, t] of Object.entries(tasks)) if (!t.free) byGroup.set(t.c, [...(byGroup.get(t.c) ?? []), id])
  for (const [cid, ids] of byGroup) {
    const cols = l.clusters[cid]?.cols ?? 1
    const taken = new Set<number>()
    // the ones already on a slot keep it; the rest are placed by where they are
    const onGrid = ids.filter((id) => {
      const t = tasks[id]
      const at = slotAt(t.slot, cols)
      return Math.abs(at.u - t.u) < 0.01 && Math.abs(at.v - t.v) < 0.01
    })
    for (const id of onGrid) taken.add(tasks[id].slot)
    for (const id of ids.filter((x) => !onGrid.includes(x)).sort((a, b) => tasks[a].slot - tasks[b].slot)) {
      const t = tasks[id]
      const n = nearestFreeSlot(taken, cols, t.u, t.v)
      taken.add(n.slot)
      tasks[id] = { ...t, slot: n.slot, u: n.u, v: n.v }
    }
  }
  for (const [id, t] of Object.entries(tasks)) if (t.free) tasks[id] = { ...t, free: snapFree(t.free) }
  // groups: all snapped, then any that now overlap make room for each other (and are snapped again), a few times over
  let clusters = Object.fromEntries(Object.entries(l.clusters).map(([id, c]) => [id, snapCluster(c)]))
  for (let pass = 0; pass < 6; pass++) {
    const next = separate(clusters)
    const pushed = Object.keys(next).filter((id) => next[id].a !== clusters[id].a || next[id].y !== clusters[id].y)
    clusters = next
    if (!pushed.length) break
    for (const id of pushed) clusters[id] = snapCluster(clusters[id])
  }
  return { tasks, clusters: separate(clusters) }
}


/* ---------- making a group bigger or smaller (the corner dots) ---------- */

/** Which side of a group a corner dot is on: dragging the right one grows it to the right (its left edge stays), and the left one the other way. */
export type Edge = 'left' | 'right'

/**
 * The smallest a group can be made on one side: every card keeps its slot (a card in the last column, or the lowest row, stops it going
 * smaller). From the left edge the columns are counted from the right, because that is the side that stays.
 */
export function minSizeOf(l: SpatialLayoutData, id: string, edge: Edge = 'right'): { cols: number; rows: number } {
  const cl = l.clusters[id]
  if (!cl) return { cols: 1, rows: 1 }
  let lastCol = 0
  let firstCol = cl.cols - 1
  let lastRow = 0
  for (const t of Object.values(l.tasks)) {
    if (t.c !== id || t.free) continue
    const col = t.slot % cl.cols
    lastCol = Math.max(lastCol, col)
    firstCol = Math.min(firstCol, col)
    lastRow = Math.max(lastRow, Math.floor(t.slot / cl.cols))
  }
  const any = Object.values(l.tasks).some((t) => t.c === id && !t.free)
  return { cols: any ? (edge === 'right' ? lastCol + 1 : cl.cols - firstCol) : 1, rows: any ? lastRow + 1 : 1 }
}

/**
 * Resize a group's grid to `cols` by `rows` slots. Cards stay exactly where they are on the screen (the columns are added or taken away on the
 * side that moved), the group's other edge stays put, and any group it now overlaps is pushed clear. Sizes are kept within what the cards need
 * and what is allowed.
 */
export function resizeCluster(l: SpatialLayoutData, id: string, cols: number, rows: number, edge: Edge = 'right'): SpatialLayoutData {
  const cur = l.clusters[id]
  if (!cur) return l
  const min = minSizeOf(l, id, edge)
  const nc = Math.max(min.cols, Math.min(MAX_COLS, Math.round(cols)))
  const nr = Math.max(min.rows, Math.min(MAX_ROWS, Math.round(rows)))
  const tasks = { ...l.tasks }
  const shift = edge === 'left' ? nc - cur.cols : 0 // (columns added on the left push every card's column number up)
  for (const [tid, t] of Object.entries(tasks)) {
    if (t.c !== id || t.free) continue
    const row = Math.floor(t.slot / cur.cols)
    const col = (t.slot % cur.cols) + shift
    const slot = row * nc + col
    tasks[tid] = { ...t, slot, ...slotAt(slot, nc) }
  }
  const needed = Math.max(1, ...Object.values(tasks).filter((t) => t.c === id && !t.free).map((t) => Math.floor(t.slot / nc) + 1))
  const grown = Math.max(needed, nr)
  const dw = (nc - cur.cols) * cellW
  const next = repose({ ...cur, cols: nc, rows: grown, minRows: nr > needed ? nr : undefined, half: (grown * cellH) / 2 }, cur.a + ((edge === 'right' ? dw : -dw) / 2) / cur.r, cur.y)
  const clusters = separate({ ...l.clusters, [id]: next }, new Set([id]))
  return { ...l, clusters, tasks }
}

/**
 * The size follows the pointer, but softly: the grid wants to be a whole number of columns and rows, so the size you are dragging to is
 * pulled most of the way toward the nearest whole one (it stretches a little past it, then snaps as the nearest changes), and `springStep` eases
 * what is drawn toward that so it never jumps.
 */
export const STRETCH = 0.4
export function detent(raw: number, min: number, max: number): { snap: number; want: number } {
  const clamped = Math.max(min - 0.45, Math.min(max + 0.45, raw))
  const snap = Math.max(min, Math.min(max, Math.round(clamped)))
  return { snap, want: snap + (clamped - snap) * STRETCH }
}
export interface Spring {
  x: number
  v: number
}
/** One step of a slightly under-damped spring (a little overshoot, then rest): `s` moves toward `to` over `dt` seconds. */
export function springStep(s: Spring, to: number, dt: number, stiffness = 300, damping = 24): Spring {
  let { x, v } = s
  const h = Math.min(dt, 1 / 30)
  v += (stiffness * (to - x) - damping * v) * h
  x += v * h
  return { x, v }
}
export const settled = (s: Spring, to: number) => Math.abs(s.x - to) < 0.004 && Math.abs(s.v) < 0.02
