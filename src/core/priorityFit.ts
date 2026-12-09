/** How big the Eisenhower grid's bubbles are at scale 1, from how much a task weighs (the same sum the view draws with). */
export const priorityRadius = (weight: number, scale = 1) => Math.max(8, Math.round((44 + weight * 44) * 0.62 * scale))

export const PRIORITY_MIN_SCALE = 0.3
export const PRIORITY_MAX_SCALE = 1.6

/**
 * The bubble scale at which the items on the grid sit comfortably: the biggest (up to 1) where they cover little of the grid,
 * overlap only slightly, and none is huge for the space. `fx` and `fy` are 0-1 positions on the grid.
 */
export function fitPriorityScale(items: { fx: number; fy: number; weight: number }[], w: number, h: number): number {
  if (!items.length || w <= 0 || h <= 0) return 1
  const n = items.length
  const pts = items.map((i) => ({ x: i.fx * w, y: i.fy * h, r: priorityRadius(i.weight) }))
  const rMax = Math.max(...pts.map((p) => p.r))
  for (let s = 1; s > PRIORITY_MIN_SCALE; s -= 0.05) {
    let area = 0
    let over = 0
    for (let i = 0; i < n; i++) {
      area += Math.PI * (pts[i].r * s) ** 2
      for (let j = i + 1; j < n; j++) {
        const reach = (pts[i].r + pts[j].r) * s
        const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)
        if (d < reach) over += 1 - d / reach
      }
    }
    if (area <= 0.3 * w * h && over <= 0.12 * n && rMax * s <= Math.min(w, h) * 0.22) return Math.round(s * 100) / 100
  }
  return PRIORITY_MIN_SCALE
}
