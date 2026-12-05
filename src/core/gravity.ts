import { isSize } from './size'
import type { TaskSize } from './types'

// The Gravity view's arithmetic: which layer a task floats in, how big its bubble is, where the layers sit in the tank, and where each bubble rests in its
// layer. Pure, so it is tested. (Big sinks to the top as the "heavy" end of the tank is a choice of the view; nothing here moves anything.)

/** Top to bottom: the fog (not sized yet), then the sizes, big at the top and quick at the bottom. */
export type Layer = 'fog' | TaskSize
export const LAYERS: Layer[] = ['fog', 'big', 'medium', 'small', 'quick']
export const SIZE_ORDER: TaskSize[] = ['quick', 'small', 'medium', 'big']

/** Bubble diameters (px at zoom 1): the smallest still holds a couple of lines of a title. */
export const DIAMETER: Record<TaskSize, number> = { quick: 56, small: 76, medium: 104, big: 140 }
export const FOG_DIAMETER = 76
export const MIN_ZOOM = 0.8
export const MAX_ZOOM = 1.5

export const layerOf = (size: unknown): Layer => (isSize(size) ? size : 'fog')
export const diameterOf = (layer: Layer, zoom = 1): number => (layer === 'fog' ? FOG_DIAMETER : DIAMETER[layer]) * zoom

/** The size whose bubble is nearest in scale to a diameter (compared as ratios, so the steps feel even). */
export function nearestSize(d: number, zoom = 1): TaskSize {
  const x = Math.log(Math.max(1, d) / zoom)
  let best: TaskSize = 'small'
  let gap = Infinity
  for (const s of SIZE_ORDER) {
    const g = Math.abs(x - Math.log(DIAMETER[s]))
    if (g < gap) {
      gap = g
      best = s
    }
  }
  return best
}

/** One step bigger (+1) or smaller (-1); a task with no size is taken as small to start from. */
export function stepSize(size: unknown, dir: 1 | -1): TaskSize {
  const i = SIZE_ORDER.indexOf(isSize(size) ? size : 'small')
  return SIZE_ORDER[Math.min(SIZE_ORDER.length - 1, Math.max(0, i + dir))]
}

const PAD_X = 10
const PAD_Y = 8
/** Room across the top of a layer for its name. */
const LABEL_H = 24
const GAP = 1.06

export const columnsFor = (width: number, d: number) => Math.max(1, Math.floor((width - PAD_X * 2) / (d * GAP)))

export interface Band {
  layer: Layer
  top: number
  height: number
}

/**
 * Where the layers sit. Each is as tall as its bubbles need (a pile of rows), never less than a bubble and a half, and when everything together is
 * shorter than the screen the spare height is shared out among the sizes (not the fog). The fog only exists while something is unsized.
 */
export function planBands(counts: Partial<Record<Layer, number>>, width: number, viewH: number, zoom = 1): { bands: Band[]; height: number } {
  const layers = LAYERS.filter((l) => l !== 'fog' || (counts.fog ?? 0) > 0)
  const need = new Map<Layer, number>()
  for (const l of layers) {
    const d = diameterOf(l, zoom)
    const rows = Math.ceil((counts[l] ?? 0) / columnsFor(width, d))
    need.set(l, Math.max(d * 1.5 + LABEL_H, rows * d * GAP + PAD_Y * 2 + LABEL_H))
  }
  const total = [...need.values()].reduce((a, b) => a + b, 0)
  const spare = Math.max(0, viewH - total)
  const sized = layers.filter((l) => l !== 'fog')
  const sizedNeed = sized.reduce((a, l) => a + need.get(l)!, 0) || 1
  let top = 0
  const bands: Band[] = layers.map((layer) => {
    const height = need.get(layer)! + (layer === 'fog' ? 0 : (spare * need.get(layer)!) / sizedNeed)
    const b = { layer, top, height }
    top += height
    return b
  })
  return { bands, height: top }
}

/** Where each of `count` bubbles rests in its layer: rows piled up from the bottom, each row centred. */
export function packHomes(count: number, band: Band, width: number, d: number): { x: number; y: number }[] {
  const cols = columnsFor(width, d)
  const out: { x: number; y: number }[] = []
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols)
    const inRow = Math.min(cols, count - row * cols)
    const x0 = (width - inRow * d * GAP) / 2 + (d * GAP) / 2
    out.push({ x: x0 + (i % cols) * d * GAP, y: band.top + band.height - PAD_Y - d / 2 - row * d * GAP })
  }
  return out
}

/** The layer a point (a y in the tank) is in: above the first is the first, below the last is the last. */
export function bandAt(bands: Band[], y: number): Band {
  for (const b of bands) if (y < b.top + b.height) return b
  return bands[bands.length - 1]
}

/** The zoom (within limits) at which the whole tank fits the height shown, or the smallest allowed. */
export function fitZoom(counts: Partial<Record<Layer, number>>, width: number, viewH: number): number {
  for (let z = MAX_ZOOM; z > MIN_ZOOM; z -= 0.05) if (planBands(counts, width, viewH, z).height <= viewH) return Math.round(z * 100) / 100
  return MIN_ZOOM
}
