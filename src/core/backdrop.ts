import type { BackdropSlot, Backdrops } from '../state/types'

// A photo behind the Pond or the flat Spatial view. Pure: which photo a view gets, how hazy it is, and how far it drifts as the view is moved.

export type BackdropView = 'pond' | 'spatial'
export const BACKDROP_VIEWS: { id: BackdropView; label: string }[] = [
  { id: 'pond', label: 'Pond' },
  { id: 'spatial', label: 'Spatial (flat)' },
]

/** The photo a view shows: the shared one, or its own. */
export const slotFor = (b: Backdrops, view: BackdropView): BackdropSlot => (b.same ? b.all : b[view])

/** Every picture in use (the shared one while one is used for all, else each view's own): the account keeps a copy of each, once, and nothing else. */
export const backdropIds = (b: Backdrops): string[] => [...new Set((b.same ? [b.all.id] : [b.pond.id, b.spatial.id]).filter((x): x is string => !!x))]

/**
 * How the photo is made soft: the clearer it is asked to be, the less blur and the thinner the lilac veil over it. At the hazy end it is just a
 * hint of colour and shape; at the clear end it is still tinted (so the bubbles and words stay easy to read).
 */
export function backdropLook(clarity: number) {
  const c = Math.min(1, Math.max(0, clarity))
  return { blur: Math.round((16 - 13 * c) * 10) / 10, saturate: 0.7 + 0.3 * c, veil: Math.round((0.84 - 0.46 * c) * 100) / 100 }
}

/**
 * The photo drifts a little as the view is moved, far more slowly than the view, and is drawn a little larger than the screen so no edge ever
 * shows. Moving a long way only eases toward a limit, never past it. Zooming scales it a hair.
 */
export const OVERSIZE = 0.08 // each side, as a fraction of the size
export function parallax(tx: number, ty: number, scale: number, w: number, h: number): string {
  const lim = (size: number) => size * OVERSIZE * 0.85
  const ease = (d: number, size: number) => lim(size) * Math.tanh((d * 0.06) / lim(size))
  const k = 1 + Math.max(-0.5, Math.min(2, scale - 1)) * 0.03
  return `translate(${ease(tx, w).toFixed(1)}px, ${ease(ty, h).toFixed(1)}px) scale(${k.toFixed(4)})`
}

// ---- changes (each returns the new settings; the caller saves it and removes the pictures `orphans` names)

/** The photo this view shows is now `id` (the shared slot while one photo is used for all, else this view's own). */
export function withPhoto(b: Backdrops, view: BackdropView, id: string): Backdrops {
  return b.same ? { ...b, all: { ...b.all, id } } : { ...b, [view]: { ...b[view], id } }
}

/** This view's photo is taken away (the shared one, while one photo is used for all: then every view loses it). */
export function withoutPhoto(b: Backdrops, view: BackdropView): Backdrops {
  return b.same ? { ...b, all: { ...b.all, id: null } } : { ...b, [view]: { ...b[view], id: null } }
}

/** How clear this view's photo is. */
export function withClarity(b: Backdrops, view: BackdropView, clarity: number): Backdrops {
  return b.same ? { ...b, all: { ...b.all, clarity } } : { ...b, [view]: { ...b[view], clarity } }
}

/**
 * "Use for all backgrounds" turned on or off. On: the photo this view shows becomes the one for all (the other view's if this has none); a different one the other view had is let go.
 * Off: the shared photo goes to each view that has none, and each view then has its own.
 */
export function withShared(b: Backdrops, view: BackdropView, on: boolean): Backdrops {
  if (on === b.same) return b
  if (on) {
    const other = view === 'pond' ? 'spatial' : 'pond'
    const pick = b[view].id ? b[view] : b[other].id ? b[other] : b.all
    return { ...b, same: true, all: { ...pick } }
  }
  // (the shared photo moves into the views, so only one place holds each picture)
  return { ...b, same: false, all: { ...b.all, id: null }, pond: b.pond.id ? b.pond : { ...b.all }, spatial: b.spatial.id ? b.spatial : { ...b.all } }
}

/** Pictures that were in use before and are not now, wherever they were: these are removed from storage. */
export const orphans = (before: Backdrops, after: Backdrops): string[] => {
  const now = new Set(backdropIds(after))
  return backdropIds(before).filter((id) => !now.has(id))
}

/** The id of the one `pref` record that carries the backdrop choice between devices. */
export const BACKDROP_PREF = 'backdrops'

const slotOf = (raw: unknown, fallback: BackdropSlot): BackdropSlot => {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const id = typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(r.id) ? r.id : null
  const clarity = typeof r.clarity === 'number' && Number.isFinite(r.clarity) ? Math.min(1, Math.max(0, r.clarity)) : fallback.clarity
  return { id, clarity }
}

/** What arrives from another device, made safe to use (anything odd falls back to "no photo, default haze"). */
export function normalizeBackdrops(raw: Record<string, unknown>, fallback: Backdrops): Backdrops {
  return { same: raw.same !== false, all: slotOf(raw.all, fallback.all), pond: slotOf(raw.pond, fallback.pond), spatial: slotOf(raw.spatial, fallback.spatial) }
}

/** The shape that travels (and is hashed for change detection). */
export const backdropWire = (b: Backdrops): Record<string, unknown> => ({ id: BACKDROP_PREF, same: b.same, all: b.all, pond: b.pond, spatial: b.spatial })
