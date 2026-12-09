import { CanvasTexture, SRGBColorSpace } from 'three'
import { flowerMarkup } from '../ui/Flower'
import { hsla as lhsla, look, LOOK } from '../core/look'
import type { DueTone } from '../core/rowModel'
import type { FlowerShape } from '../core/types'
import { DANGER_INK, ROSE_SOFT, TOKENS } from '../ui/palette'

// Drawing a task (or a group's name) onto a small canvas, to be a texture in the 3D scene. The look IS the pond bubble's (`core/look.ts`:
// the same shine, glow, outline and shadow, deeper when urgent), just not round, laid over the app's cream so a card is opaque.

export interface CardInfo {
  title: string
  hue: number
  done: boolean
  /** The date chip's words (from `dueInfo`, so it reads as it does in every view) and its tone. */
  due?: string | null
  dueTone?: DueTone
  /** 0 to 1: how urgent, which deepens the colour (as it does in the pond). */
  urgency?: number
  /** 0 to 100, when it is part way. */
  progress?: number
  /** A picture, if it has one (drawn faintly behind the words). */
  image?: HTMLImageElement | null
  imageUrl?: string | null
  tally?: { done: number; total: number } | null
  /** Whether the count has the round + (an item count does; a checklist's entries and a goal's times are ticked elsewhere). */
  tallyPlus?: boolean
  /** Which marks it carries, as letters: b a reminder, r repeats, p a place, u a person. Drawn as small icons after the date chip. */
  marks?: string
  /** The hues of its other groups (at most four): the first two tint the card softly, all of them are drawn as little dots. */
  extras?: number[]
  /** The item is the one open in the details: it is lit wherever it shows. */
  selected?: boolean
}

/** The card itself, and the room around it in the texture for its soft shadow. */
const CARD_BODY = { w: 368, h: 128 } // (the same shape as the card in the world, 1.9 by 0.66, so nothing in the texture is stretched)
const PAD_X = 18
const PAD_Y = 26
export const CARD_PX = { w: CARD_BODY.w + PAD_X * 2, h: CARD_BODY.h + PAD_Y * 2 }
/** How much bigger than the card the texture's plane must be, so the card keeps its world size. */
export const CARD_PLANE = { x: CARD_PX.w / CARD_BODY.w, y: CARD_PX.h / CARD_BODY.h }
/** The app's cream (--color-cream-50 / --color-cream-100), for blending the cards' gradient into the same background. */
const CREAM_LIGHT = '#fffdf9'
const CHIP: Record<DueTone, { fill: string; ink: string }> = {
  today: { fill: 'rgba(225,208,244,0.85)', ink: TOKENS['--color-lilac-700'] },
  late: { fill: ROSE_SOFT, ink: DANGER_INK },
  later: { fill: 'rgba(255,255,255,0.8)', ink: TOKENS['--color-ink-soft'] },
}
const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h < 0 ? 0 : h},${h < 0 ? 0 : s}%,${l}%,${a})`

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

/** Break a title into at most `max` lines that fit `width`, with an ellipsis if it runs on. */
export function wrapTitle(g: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  if (max <= 1) {
    // one line: the whole title, or as much as fits with an ellipsis
    const all = words.join(' ')
    if (g.measureText(all).width <= width) return [all]
    let t = all
    while (t.length > 1 && g.measureText(`${t}…`).width > width) t = t.slice(0, -1)
    return [`${t.trimEnd()}…`]
  }
  const lines: string[] = []
  let cur = ''
  for (let i = 0; i < words.length; i++) {
    const tryLine = cur ? `${cur} ${words[i]}` : words[i]
    if (g.measureText(tryLine).width <= width || !cur) cur = tryLine
    else {
      lines.push(cur)
      cur = words[i]
      if (lines.length === max - 1) {
        cur = words.slice(i).join(' ')
        break
      }
    }
  }
  if (cur) lines.push(cur)
  if (lines.length > max) lines.length = max
  const last = lines.length - 1
  if (last >= 0) {
    let t = lines[last]
    if (g.measureText(t).width > width) {
      while (t.length > 1 && g.measureText(`${t}…`).width > width) t = t.slice(0, -1)
      lines[last] = `${t}…`
    }
  }
  return lines
}

/** `scale` below 1 draws a smaller texture (many tasks on screen at once: kinder to memory), with the same layout. */
const taskImages = new Map<string, HTMLImageElement>()
export function cardImage(src: string | null | undefined, onLoad: () => void): HTMLImageElement | undefined {
  if (!src) return undefined
  const cached = taskImages.get(src)
  if (cached?.complete && cached.naturalWidth > 0) return cached
  if (cached) return undefined
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = onLoad
  img.src = src
  taskImages.set(src, img)
  return undefined
}

export function drawCard(canvas: HTMLCanvasElement, c: CardInfo, scale = 1) {
  canvas.width = Math.round(CARD_PX.w * scale)
  canvas.height = Math.round(CARD_PX.h * scale)
  const g = canvas.getContext('2d')!
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.setTransform(scale, 0, 0, scale, 0, 0)
  g.clearRect(0, 0, CARD_PX.w, CARD_PX.h)
  const x = PAD_X
  const y = PAD_Y
  const w = CARD_BODY.w
  const h = CARD_BODY.h
  const R = 36 // the row's corner: well rounded (the card is 112 tall, so a full pill would be 56)
  const lk = look(c.hue, c.urgency)
  g.save()
  // opaque like the pond's bubbles look over the page (only a ticked-off one goes see-through)
  g.globalAlpha = c.done ? 0.5 : 1
  g.shadowColor = lhsla(lk.h, lk.shadow.s, lk.shadow.l, lk.shadow.a)
  // the same one shadow as in CSS, at the card's scale (this texture is about 4x the size it shows at)
  g.shadowBlur = LOOK.drop.blur * 1.6
  g.shadowOffsetY = LOOK.drop.y * 1.8
  roundRect(g, x, y, w, h, R)
  g.fillStyle = CREAM_LIGHT
  g.fill()
  g.shadowColor = 'transparent'
  // the bubble's layers, bottom to top: the white base, the group's glow lower right, the shine upper left
  g.fillStyle = `rgba(255,255,255,${LOOK.baseAlpha})`
  g.fill()
  g.save()
  roundRect(g, x, y, w, h, R)
  g.clip()
  const ellipse = (at: readonly [number, number], stop: number, color: string) => {
    // CSS "ellipse at X Y" sizes itself to the farthest corner: radii are the far sides times root two
    const fx = Math.max(at[0], 1 - at[0]) * w * Math.SQRT2
    const fy = Math.max(at[1], 1 - at[1]) * h * Math.SQRT2
    g.save()
    g.translate(x + at[0] * w, y + at[1] * h)
    g.scale(fx, fy)
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    gr.addColorStop(0, color)
    gr.addColorStop(stop, color.replace(/[\d.]+\)$/, '0)'))
    g.fillStyle = gr
    g.fillRect(-2, -2, 4, 4)
    g.restore()
  }
  ellipse(LOOK.glow.at, LOOK.glow.stop, lhsla(lk.h, lk.fill.s, lk.fill.l, lk.fill.a))
  // the other groups, as softer glows further along the card (a grey one tints nothing)
  ;(c.extras ?? []).slice(0, 2).forEach((eh, i) => {
    if (eh < 0) return
    const lx = look(eh, c.urgency)
    ellipse(i === 0 ? [0.84, 1.08] : [0.2, 1.08], 0.36, lhsla(lx.h, lx.fill.s, lx.fill.l, lx.fill.a * 0.85))
  })
  ellipse(LOOK.shine.at, LOOK.shine.stop, `rgba(255,255,255,${LOOK.shine.alpha})`)
  g.restore()
  // the 1px border in the group's colour. The card is drawn about 4x the size it shows at, so the line is thinner than 1px of texture and
  // fully opaque: a hairline here is about one screen pixel at the usual zoom, and grows and shrinks with the card when it is zoomed
  roundRect(g, x, y, w, h, R)
  g.lineWidth = 2.5
  g.strokeStyle = lhsla(lk.h, lk.outline.s, lk.outline.l - 4, 1)
  g.stroke()
  if (c.selected) {
    // lit: a glowing ring in its colour, outside the card's own outline
    g.save()
    g.shadowColor = lhsla(lk.h, 85, 58, 0.95)
    g.shadowBlur = 22
    roundRect(g, x, y, w, h, R)
    g.lineWidth = 7
    g.strokeStyle = lhsla(lk.h, 75, 52, 0.85)
    g.stroke()
    g.restore()
  }
  if (c.image) {
    g.save()
    roundRect(g, x, y, w, h, R)
    g.clip()
    g.globalAlpha = 0.42
    // (covers the card, cropped from the middle, never stretched)
    const iw = c.image.naturalWidth || c.image.width
    const ih = c.image.naturalHeight || c.image.height
    if (iw > 0 && ih > 0) {
      const k = Math.max(w / iw, h / ih)
      const sw = w / k
      const sh = h / k
      g.drawImage(c.image, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h)
    }
    g.restore()
  }
  // the check: an inset circle (a well), filled in the group's colour when ticked
  // (pinned at the top, level with the title's first line: every card is the same height, and nothing is centred on what is below)
  const PAD = 12
  const LH = 34 // (20px a line in the flat view, at this scale)
  const cx = x + 40
  const cy = y + PAD + LH / 2
  const cr = 19
  g.save()
  g.beginPath()
  g.arc(cx, cy, cr, 0, Math.PI * 2)
  g.clip()
  if (c.done) {
    const f = g.createRadialGradient(cx - 6, cy - 8, 2, cx, cy, cr)
    f.addColorStop(0, hsl(c.hue, 65, 72, 1))
    f.addColorStop(1, hsl(c.hue, 60, 56, 1))
    g.fillStyle = f
  } else g.fillStyle = 'rgba(255,255,255,0.55)'
  g.fillRect(cx - cr, cy - cr, cr * 2, cr * 2)
  // the inner shadow that makes it a well: a dark ring just outside the circle, blurred inward
  g.shadowColor = hsl(c.hue, 40, 30, 0.45)
  g.shadowBlur = 9
  g.shadowOffsetX = 3
  g.shadowOffsetY = 4
  g.lineWidth = 12
  g.strokeStyle = 'rgba(0,0,0,0.5)'
  g.beginPath()
  g.arc(cx, cy, cr + 6, 0, Math.PI * 2)
  g.stroke()
  g.restore()
  g.beginPath()
  g.arc(cx, cy, cr, 0, Math.PI * 2)
  g.lineWidth = 2
  g.strokeStyle = 'rgba(255,255,255,0.85)'
  g.stroke()
  if (c.done) {
    g.beginPath()
    g.moveTo(cx - 10, cy + 1)
    g.lineTo(cx - 3, cy + 9)
    g.lineTo(cx + 12, cy - 9)
    g.lineWidth = 5
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.strokeStyle = '#fff'
    g.stroke()
  }
  // the words start at the top, beside the check, and wrap onto whatever room is left: the date chip (if there is one) sits at the bottom of the
  // card and the progress bar under it, so a card with neither has the title all the way down. Every card is the same height.
  const tx = cx + cr + 16
  const maxW = x + w - 18 - tx
  g.fillStyle = c.done ? 'rgba(80,70,100,0.7)' : TOKENS['--color-ink']
  // a little white glow around the words, as on every other item
  g.shadowColor = LOOK.textGlow.color
  g.shadowBlur = LOOK.textGlow.blur
  g.textBaseline = 'middle'
  const onPhoto = !!c.image
  // the same face and weight as a card's title in the flat view (14px there, in a card 212px wide; this card is 368 wide, so 24px)
  g.font = `400 24px ui-rounded,'SF Pro Rounded','Nunito',system-ui,-apple-system,'Segoe UI',sans-serif`
  const chipH = 26
  const hasBar = c.progress != null && c.progress < 100 && !c.done
  const bottom = y + h - PAD - (hasBar ? 8 : 0)
  const chipTop = bottom - chipH
  const counting = !!c.tally && !c.done
  const marks = c.marks ?? ''
  const limit = c.due || counting || marks ? chipTop - 4 : bottom
  const top = y + PAD
  const room = Math.max(1, Math.floor((limit - top) / LH))
  // (a picture with no title is left without words: no "Untitled" laid over it)
  const lines = c.title || !(c.image || c.imageUrl) ? wrapTitle(g, c.title || 'Untitled', maxW, room) : []
  lines.forEach((ln, i) => {
    if (onPhoto && !c.done) {
      // over a picture the words get a wider, whiter halo (drawn first, under the words), so they stay readable on dark or busy photos
      g.save()
      g.shadowColor = 'rgba(255,255,255,0.95)'
      g.shadowBlur = 14
      g.fillStyle = 'rgba(255,255,255,0.9)'
      g.fillText(ln, tx, top + LH / 2 + i * LH)
      g.fillText(ln, tx, top + LH / 2 + i * LH)
      g.restore()
    }
    g.fillText(ln, tx, top + LH / 2 + i * LH)
    if (c.done) g.fillRect(tx, top + LH / 2 + i * LH, g.measureText(ln).width, 2.5)
  })
  g.shadowColor = 'transparent'
  g.shadowBlur = 0
  // the bottom row reads as in the flat card, left to right: the date chip, then (at the right) the other groups' dots and, last, the
  // count with its round plus (an action, so it ends the row, just before the edge where the grab handle is in the flat views)
  let rowX = cx - cr // (the details start under the check, at the card's left edge, as the bar does)
  let tallyLeft = x + w - 18
  if (counting) {
    const py = chipTop + chipH / 2
    const bw = 34 // (the flat card's 20px button, at this card's scale)
    const tot = `/${c.tally!.total}`
    g.textBaseline = 'middle'
    g.fillStyle = TOKENS['--color-ink']
    g.font = "700 22px ui-rounded,'SF Pro Rounded',system-ui,sans-serif"
    const dw = g.measureText(String(c.tally!.done)).width
    g.font = "400 19px ui-rounded,'SF Pro Rounded',system-ui,sans-serif"
    const tw = g.measureText(tot).width
    const plus = !!c.tallyPlus && c.tally!.done < c.tally!.total
    const bx = x + w - 18 - bw
    const textX = (plus ? bx - 8 : x + w - 18) - tw - dw
    g.font = "700 22px ui-rounded,'SF Pro Rounded',system-ui,sans-serif"
    g.fillText(String(c.tally!.done), textX, py + 1)
    g.font = "400 19px ui-rounded,'SF Pro Rounded',system-ui,sans-serif"
    g.fillText(tot, textX + dw, py + 1)
    if (plus) roundRect(g, bx, py - bw / 2, bw, bw, bw / 2)
    g.fillStyle = 'rgba(139,105,190,0.94)'
    if (plus) g.fill()
    // a plus drawn from two strokes, so it is centred exactly (a glyph sits high or low in its box)
    const px = bx + bw / 2
    if (plus) {
      g.beginPath()
      g.moveTo(px - 8, py)
      g.lineTo(px + 8, py)
      g.moveTo(px, py - 8)
      g.lineTo(px, py + 8)
      g.lineWidth = 3.5
      g.lineCap = 'round'
      g.strokeStyle = '#fff'
      g.stroke()
    }
    tallyLeft = textX - 10
  }
  if (c.due) {
    g.font = `600 19px ui-rounded,'SF Pro Rounded',system-ui,sans-serif`
    const icon = 15 // (the little calendar, as on the flat card's chip)
    const gap = 6
    const chipW = Math.min(g.measureText(c.due).width + icon + gap + 22, tallyLeft - rowX)
    const py = chipTop + chipH / 2
    roundRect(g, rowX, chipTop, chipW, chipH, chipH / 2)
    // the same three tones as the chip everywhere else: today, late, a later day
    const tone = CHIP[c.dueTone ?? 'later']
    g.fillStyle = tone.fill
    g.fill()
    // the calendar: a rounded page, a bar across its top and two rings, in the chip's ink
    const ix = rowX + 11
    const iy = py - icon / 2
    g.save()
    g.strokeStyle = tone.ink
    g.lineWidth = 1.8
    g.lineCap = 'round'
    roundRect(g, ix, iy + 2, icon, icon - 2, 3)
    g.stroke()
    g.beginPath()
    g.moveTo(ix, iy + 6.5)
    g.lineTo(ix + icon, iy + 6.5)
    g.moveTo(ix + 4, iy)
    g.lineTo(ix + 4, iy + 3.5)
    g.moveTo(ix + icon - 4, iy)
    g.lineTo(ix + icon - 4, iy + 3.5)
    g.stroke()
    g.restore()
    // the words sit on the middle of the lowercase letters (not of the line), so they and the icon read as centred together
    g.fillStyle = tone.ink
    g.textBaseline = 'alphabetic'
    g.fillText(c.due, ix + icon + gap, py + g.measureText('X').actualBoundingBoxAscent / 2)
    g.textBaseline = 'middle'
    rowX += chipW + 8
  }
  // the marks (a reminder, a repeat, a place, a person): small icons in a fixed order, as many as there is room for (the person and the
  // place go first when the row is short, as on the flat card)
  if (marks) {
    const ink = 'rgba(95,70,140,0.9)'
    const size = 21
    const room = tallyLeft - (c.extras?.length ? 8 + (c.extras.length - 1) * 17 + 24 : 0) - rowX
    const fit = Math.max(0, Math.floor(room / (size + 7)))
    const order = ['b', 'r', 'p', 'u'].filter((m) => marks.includes(m)).slice(0, fit)
    order.forEach((m) => {
      g.save()
      g.translate(rowX + (order.indexOf(m) * (size + 7)), chipTop + chipH / 2 - size / 2)
      g.scale(size / 24, size / 24)
      g.strokeStyle = ink
      g.lineWidth = 1.9
      g.lineCap = 'round'
      g.lineJoin = 'round'
      for (const d of MARK_PATHS[m]) g.stroke(new Path2D(d))
      g.restore()
    })
  }
  g.shadowColor = 'transparent'
  g.shadowBlur = 0
  if (c.progress != null && c.progress < 100 && !c.done) {
    // the bar runs the card's full width, close to the bottom edge, as in the flat card (an outlined track in a pale fill)
    const bx = cx - cr
    const bw = w - 2 * (cx - cr - x)
    roundRect(g, bx, y + h - 14, bw, 6, 3)
    g.fillStyle = 'rgba(255,255,255,0.8)'
    g.fill()
    g.lineWidth = 1.5
    g.strokeStyle = hsl(c.hue, 50, 66, 0.55)
    g.stroke()
    if (c.progress > 0) {
      roundRect(g, bx, y + h - 14, Math.max(6, (bw * c.progress) / 100), 6, 3)
      g.fillStyle = hsl(c.hue, 60, 62, 1)
      g.fill()
    }
  }
  // a little dot for each of its other groups (up to four), bottom right
  const extra = (c.extras ?? []).slice(0, 4)
  if (extra.length) {
    const right = tallyLeft - 8
    extra.forEach((eh, i) => {
      const cx2 = right - i * 17
      const cy2 = y + h - 21
      g.save()
      g.shadowColor = 'rgba(40,20,70,0.35)'
      g.shadowBlur = 3
      g.shadowOffsetY = 1.5
      g.beginPath()
      g.arc(cx2, cy2, 8.5, 0, Math.PI * 2)
      g.fillStyle = 'rgba(255,255,255,0.96)'
      g.fill()
      g.restore()
      g.beginPath()
      g.arc(cx2, cy2, 6.2, 0, Math.PI * 2)
      g.fillStyle = eh < 0 ? 'hsl(0,0%,66%)' : hsl(eh, 62, 62, 1)
      g.fill()
    })
  }
  g.restore()
}

/** The marks' outlines (the same drawings as the icons in the flat views, on a 24 by 24 square). */
const MARK_PATHS: Record<string, string[]> = {
  b: ['M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5Z', 'M10 20.5a2 2 0 0 0 4 0'],
  r: ['M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16', 'M8 16H3v5'],
  p: ['M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z', 'M14.3 10a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0Z'],
  u: ['M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z', 'M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5'],
}

export interface HubInfo {
  name: string
  hue: number
  shape?: FlowerShape
  count: number
  depth: number
  /** Folded down to just its name. */
  collapsed?: boolean
}
export const HUB_PX = { w: 512, h: 96 }

/** A group's flower, drawn once from its SVG and kept (it calls back when it has loaded, so the name can be drawn again). */
const flowers = new Map<string, HTMLImageElement>()
export function flowerImage(hue: number, shape: FlowerShape | undefined, onLoad: () => void): HTMLImageElement | undefined {
  const key = `${shape ?? 'blossom'}:${hue}`
  const have = flowers.get(key)
  if (have) return have.complete && have.naturalWidth ? have : undefined
  const img = new Image()
  img.onload = onLoad
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(flowerMarkup(hue, shape ?? 'blossom', 96))}`
  flowers.set(key, img)
  return undefined
}

export function drawHub(canvas: HTMLCanvasElement, hub: HubInfo, onFlower: () => void = () => {}, hover = false) {
  canvas.width = HUB_PX.w
  canvas.height = HUB_PX.h
  const g = canvas.getContext('2d')!
  g.clearRect(0, 0, canvas.width, canvas.height)
  // the pond's group name: bold italic serif in the group's own colour, no bubble behind it, a soft white glow to keep it readable.
  // In front: a twirl (down when open, right when folded) and the group's flower; after it, the count in a small pale chip.
  const mid = canvas.height / 2
  if (hover) {
    // something is being carried over this name: a soft glow behind it says it would land here
    roundRect(g, 2, 6, canvas.width - 4, canvas.height - 12, (canvas.height - 12) / 2)
    g.fillStyle = hub.hue < 0 ? 'rgba(255,255,255,0.8)' : hsl(hub.hue, 70, 92, 0.9)
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = hub.hue < 0 ? 'rgba(180,170,200,0.9)' : hsl(hub.hue, 70, 60, 0.9)
    g.stroke()
  }
  const ink = hub.hue < 0 ? 'hsl(270,20%,38%)' : hsl(hub.hue, 50, 36, 1)
  g.fillStyle = ink
  g.beginPath()
  if (hub.collapsed) {
    g.moveTo(14, mid - 11)
    g.lineTo(14, mid + 11)
    g.lineTo(32, mid)
  } else {
    g.moveTo(10, mid - 7)
    g.lineTo(34, mid - 7)
    g.lineTo(22, mid + 12)
  }
  g.closePath()
  g.globalAlpha = 0.75
  g.fill()
  g.globalAlpha = 1
  const fl = flowerImage(hub.hue, hub.shape, onFlower)
  if (fl) g.drawImage(fl, 50, mid - 24, 48, 48)
  const x = 108
  g.textBaseline = 'middle'
  g.font = `600 22px ui-rounded,'SF Pro Rounded',system-ui,sans-serif`
  const n = String(hub.count)
  const cw = Math.max(34, g.measureText(n).width + 18)
  g.font = `italic 700 54px 'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif`
  const label = wrapTitle(g, hub.name, canvas.width - x - cw - 30, 1)[0] ?? hub.name
  g.shadowColor = 'rgba(255,255,255,0.95)'
  g.shadowBlur = 8
  g.fillStyle = ink
  g.fillText(label, x, mid + 1)
  g.fillText(label, x, mid + 1)
  g.shadowColor = 'transparent'
  const tw = g.measureText(label).width
  const cx = x + tw + 14
  roundRect(g, cx, mid - 17, cw, 34, 17)
  g.fillStyle = hub.hue < 0 ? 'rgba(235,232,240,0.9)' : hsl(hub.hue, 60, 90, 0.95)
  g.fill()
  g.font = `600 22px ui-rounded,'SF Pro Rounded',system-ui,sans-serif`
  g.fillStyle = ink
  g.textAlign = 'center'
  g.fillText(n, cx + cw / 2, mid + 1)
  g.textAlign = 'left'
}

/**
 * The pane behind a group's cards, drawn at the pane's own proportions (48 px a unit) with large round corners, a soft tint of the
 * group's colour blended into the cream, a fine outline and a faint glow, so nothing is a hard square.
 */
export function drawPlate(wUnits: number, hUnits: number, hue: number, hover = false): CanvasTexture {
  const PX = 48
  const w = Math.max(32, Math.round(wUnits * PX))
  const h = Math.max(32, Math.round(hUnits * PX))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  const pad = 6
  const radius = Math.min(2.4 * PX, (Math.min(w, h) - pad * 2) / 2)
  roundRect(g, pad, pad, w - pad * 2, h - pad * 2, radius)
  g.fillStyle = hue < 0 ? 'rgba(236,236,236,0.34)' : hsl(hue, 60, 84, hover ? 0.62 : 0.3)
  g.fill()
  g.lineWidth = hover ? 6 : 3
  g.strokeStyle = hue < 0 ? 'rgba(200,200,200,0.55)' : hsl(hue, hover ? 70 : 55, hover ? 58 : 72, hover ? 0.95 : 0.5)
  g.stroke()
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}
