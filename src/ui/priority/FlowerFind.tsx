import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as sound from '../../audio/engine'
import { makePuzzle, sizeFor, type Puzzle } from '../../core/flowerfind'
import { useStore } from '../../state/store'
import { Flower } from '../Flower'
import { colorVars } from '../taskColor'
import { WaterRipples, type WaterHandle } from '../WaterRipples'

/** The colours of the regions (lilac, amber, teal, pink, blue, lime, coral, indigo): far enough apart to tell at a glance. */
const HUES = [285, 40, 175, 340, 215, 100, 10, 250]
const LIVES = 3
const DOUBLE_MS = 350

type Mark = 'open' | 'faded' | 'wrong' | 'flower'
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Flower Find: a grid of bubbles in coloured patches, and a flower hidden in one bubble of each colour: one in every row and column,
 * and none touching another. Tap a bubble to fade it (you think it is empty); double-tap to say "the flower is here". A wrong guess
 * pops one of the three little bubbles at the top; when all three are gone the game is over.
 */
export function FlowerFind({ onClose }: { onClose: () => void }) {
  const best = useStore((s) => s.settings.flowerBest)
  const [phase, setPhase] = useState<'idle' | 'play' | 'won' | 'over'>('idle')
  const [solved, setSolved] = useState(0)
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null)
  const [hues, setHues] = useState<number[]>(HUES)
  const [marks, setMarks] = useState<Mark[][]>([])
  const [lives, setLives] = useState(LIVES)
  const [popping, setPopping] = useState<number | null>(null)
  const [announce, setAnnounce] = useState('')
  const [side, setSide] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  const water = useRef<WaterHandle>(null)
  const cells = useRef(new Map<string, HTMLElement>())
  const last = useRef<{ id: string; t: number } | null>(null)
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms))
  const g = useRef({ phase: 'idle' as 'idle' | 'play' | 'won' | 'over', solved: 0, found: 0, lives: LIVES, puzzle: null as Puzzle | null, marks: [] as Mark[][] }).current
  g.phase = phase

  // the board is the biggest square that fits under the top bar
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const size = () => setSide(Math.max(0, Math.floor(Math.min(el.clientWidth - 16, el.clientHeight - 56))))
    size()
    const ro = new ResizeObserver(size)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  const begin = useCallback((count: number) => {
    const n = sizeFor(count)
    const p = makePuzzle(n)
    g.puzzle = p
    g.found = 0
    g.lives = LIVES
    g.marks = Array.from({ length: n }, () => new Array<Mark>(n).fill('open'))
    setPuzzle(p)
    setHues([...HUES].sort(() => Math.random() - 0.5).slice(0, n))
    setMarks(g.marks)
    setLives(LIVES)
    setPopping(null)
    setPhase('play')
    g.phase = 'play'
    setAnnounce(`Puzzle ${count + 1}: ${n} by ${n}`)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => {
    timers.current.forEach(clearTimeout)
    g.solved = 0
    setSolved(0)
    begin(0)
  }

  /** a ripple on the water under the board, from the middle of a bubble */
  const ripple = (r: number, c: number, strength: number, grow = 1) => {
    const box = wrap.current?.getBoundingClientRect()
    const el = cells.current.get(`${r}:${c}`)
    if (!box || !el || calm()) return
    const b = el.getBoundingClientRect()
    const s = b.width
    water.current?.ripple(b.left + b.width / 2 - box.left, b.top + b.height / 2 - box.top, { hw: s * 0.5 * grow, hh: s * 0.5 * grow, strength })
  }
  /** the bubbles near one that was just answered give a little, away from it, and spring back */
  const jiggle = (r: number, c: number, strength: number) => {
    if (calm() || !g.puzzle) return
    const n = g.puzzle.n
    const s = side / n
    cells.current.forEach((el, id) => {
      const [rr, cc] = id.split(':').map(Number)
      const d = Math.hypot(rr - r, cc - c)
      if (d > 5) return
      const amp = (strength * 0.34 * s) / (1 + d * 0.7)
      const ux = d ? (cc - c) / d : 0
      const uy = d ? (rr - r) / d : 0
      el.animate(
        [
          { translate: '0 0' },
          { translate: `${ux * amp}px ${uy * amp}px`, offset: 0.25 },
          { translate: `${-ux * amp * 0.45}px ${-uy * amp * 0.45}px`, offset: 0.55 },
          { translate: `${ux * amp * 0.15}px ${uy * amp * 0.15}px`, offset: 0.8 },
          { translate: '0 0' },
        ],
        { duration: 720, delay: d * 45, easing: 'ease-out' },
      )
    })
  }

  const set = (r: number, c: number, m: Mark) => {
    g.marks = g.marks.map((row, i) => (i === r ? row.map((v, j) => (j === c ? m : v)) : row))
    setMarks(g.marks)
  }

  const guess = (r: number, c: number) => {
    const p = g.puzzle!
    if (p.flower[r] === c) {
      set(r, c, 'flower')
      g.found++
      sound.bloom()
      ripple(r, c, 0.75, 1.6)
      jiggle(r, c, 1)
      setAnnounce(`A flower! ${g.found} of ${p.n}`)
      if (g.found === p.n) {
        g.phase = 'won'
        setPhase('won')
        g.solved++
        setSolved(g.solved)
        useStore.getState().setFlowerBest(g.solved)
        later(() => ripple(Math.floor(p.n / 2), Math.floor(p.n / 2), 0.9, 4), 350)
        later(() => begin(g.solved), 2300)
      }
    } else {
      set(r, c, 'wrong')
      sound.pop()
      sound.buzz()
      ripple(r, c, 0.4)
      jiggle(r, c, 0.6)
      g.lives--
      setPopping(g.lives) // (the little bubble that goes)
      later(() => setPopping(null), 450)
      later(() => setLives(g.lives), 280)
      setAnnounce(`No flower there. ${g.lives} ${g.lives === 1 ? 'try' : 'tries'} left`)
      if (g.lives <= 0) {
        g.phase = 'over'
        useStore.getState().setFlowerBest(g.solved)
        later(() => setPhase('over'), 900)
      }
    }
  }

  const board = useRef<HTMLDivElement>(null)
  const swipe = useRef<{ mode: 'fade' | 'clear'; moved: boolean; seen: Set<string>; start: string } | null>(null)
  const cellAt = (e: React.PointerEvent): [number, number] | null => {
    const box = board.current?.getBoundingClientRect()
    if (!box || !g.puzzle) return null
    const x = e.clientX - box.left
    const y = e.clientY - box.top
    if (x < 0 || y < 0 || x >= box.width || y >= box.height) return null
    const sz = box.width / g.puzzle.n
    return [Math.floor(y / sz), Math.floor(x / sz)]
  }
  /** fade a bubble, or bring it back (with a small tick); one already answered is left alone */
  const mark = (r: number, c: number, mode: 'fade' | 'clear') => {
    const m = g.marks[r][c]
    if (mode === 'fade' && m === 'open') set(r, c, 'faded')
    else if (mode === 'clear' && m === 'faded') set(r, c, 'open')
    else return
    sound.sliderTick()
  }
  /**
   * One tap fades a bubble (or brings it back); two quick taps on the same one is a guess; and dragging across bubbles fades each of them
   * as the finger passes (or, starting on a faded one, brings each back).
   */
  const down = (e: React.PointerEvent) => {
    if (g.phase !== 'play' || (e.pointerType === 'mouse' && e.button !== 0)) return
    const at = cellAt(e)
    if (!at) return
    const [r, c] = at
    const id = `${r}:${c}`
    const m = g.marks[r][c]
    if (m === 'wrong' || m === 'flower') return
    const now = Date.now()
    if (last.current && last.current.id === id && now - last.current.t < DOUBLE_MS) {
      last.current = null
      set(r, c, 'open') // (the first tap's fade is taken back: this is a guess, not a note)
      return guess(r, c)
    }
    const mode = m === 'faded' ? 'clear' : 'fade'
    swipe.current = { mode, moved: false, seen: new Set([id]), start: id }
    board.current?.setPointerCapture(e.pointerId)
    mark(r, c, mode)
    jiggle(r, c, 0.25)
  }
  const move = (e: React.PointerEvent) => {
    const sw = swipe.current
    if (!sw) return
    const at = cellAt(e)
    if (!at) return
    const id = `${at[0]}:${at[1]}`
    if (sw.seen.has(id)) return
    sw.seen.add(id)
    sw.moved = true
    mark(at[0], at[1], sw.mode)
  }
  const up = () => {
    const sw = swipe.current
    swipe.current = null
    // a tap that went nowhere can be the first half of a double-tap; a swipe never is
    last.current = sw && !sw.moved ? { id: sw.start, t: Date.now() } : null
  }

  const n = puzzle?.n ?? 5
  const s = side / n
  const shown = useMemo(() => puzzle, [puzzle])
  const ended = phase === 'over'

  return (
    <div data-flower-game role="dialog" aria-label="Flower Find" className="absolute inset-0 z-30 flex flex-col rounded-[2rem] bg-white">
      <div className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-[2rem]">
        <div className="flex items-center justify-between px-4 pt-3 text-xs text-ink-soft">
          <span className="flex items-center gap-1.5" role="status" aria-label={`${lives} tries left`}>
            {Array.from({ length: LIVES }, (_, i) =>
              i < lives || popping === i ? <span key={i} aria-hidden className={`pad block h-5 w-5 rounded-full ${popping === i ? 'bubble-pop' : ''}`} style={colorVars(285, 1)} /> : <span key={i} aria-hidden className="block h-5 w-5 rounded-full border border-dashed border-ink-faint/40" />,
            )}
          </span>
          <span className="flex items-center gap-3 whitespace-nowrap tabular-nums">
            <span>
            solved <b className="font-display text-2xl font-bold leading-none text-lilac-600">{solved}</b>
            <span className="ml-3 text-[0.65rem] text-ink-faint">
              best <b className="font-display text-sm font-bold text-lilac-500">{Math.max(best, solved)}</b>
            </span>
            </span>
            <button type="button" onClick={onClose} aria-label="Leave the game" className="grid h-8 w-8 place-items-center rounded-full text-ink-faint hover:bg-white/70 hover:text-ink">
              ✕
            </button>
          </span>
        </div>
        <div ref={wrap} className="relative min-h-0 flex-1">
          <WaterRipples ref={water} className="pointer-events-none absolute inset-0" />
          {shown && phase !== 'idle' && (
            <div ref={board} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="absolute left-1/2 top-2 -translate-x-1/2 touch-none select-none" style={{ width: side, height: side, display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, gridTemplateRows: `repeat(${n}, 1fr)` }}>
              {shown.region.flatMap((row, r) =>
                row.map((reg, c) => {
                  const m = marks[r]?.[c] ?? 'open'
                  const faded = m === 'faded' || m === 'wrong'
                  const answer = ended && shown.flower[r] === c && m !== 'flower'
                  return (
                    <button
                      key={`${r}:${c}:${shown.flower.join('')}`}
                      type="button"
                      ref={(el) => {
                        if (el) cells.current.set(`${r}:${c}`, el)
                        else cells.current.delete(`${r}:${c}`)
                      }}
                      onKeyDown={(e) => {
                        if (g.phase !== 'play') return
                        if (e.key === 'Enter' && g.marks[r][c] !== 'wrong' && g.marks[r][c] !== 'flower') guess(r, c)
                        else if (e.key === ' ') (e.preventDefault(), mark(r, c, g.marks[r][c] === 'faded' ? 'clear' : 'fade'))
                      }}
                      aria-label={`Row ${r + 1}, column ${c + 1}, colour ${reg + 1}${m === 'flower' ? ', flower' : faded ? ', faded' : ''}`}
                      className="relative grid place-items-center outline-none [touch-action:manipulation] focus-visible:ring-2 focus-visible:ring-lilac-400"
                      style={{ width: s, height: s }}
                    >
                      <span
                        aria-hidden
                        className={`pad grid place-items-center rounded-full transition-[opacity,transform,filter] duration-300 ${faded ? 'scale-90 opacity-30 saturate-50' : ''} ${m === 'flower' ? 'bubble-in' : ''}`}
                        style={{ ...colorVars(hues[reg] ?? 285, 1), width: s * 0.92, height: s * 0.92 }}
                      >
                        {(m === 'flower' || answer) && (
                          <span className={`bubble-in ${answer ? 'opacity-70' : ''}`} style={{ display: 'grid' }}>
                            <Flower hue={hues[reg] ?? 285} shape="blossom" mono={false} size={s * 0.56} />
                          </span>
                        )}
                      </span>
                    </button>
                  )
                }),
              )}
            </div>
          )}
          {phase === 'won' && (
            <div key={solved} className="all-cleared pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center font-display text-5xl italic leading-tight text-lilac-700/80" aria-hidden>
              All found!
            </div>
          )}
          {(phase === 'idle' || phase === 'over') && (
            <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center px-4">
              <div className="glass pointer-events-auto flex w-fit max-w-[min(100%,24rem)] flex-col items-center gap-3 rounded-2xl !bg-white/95 px-6 py-4 text-center">
                <div className="font-display text-xl leading-tight">{phase === 'over' ? 'Game over!' : 'Flower Find'}</div>
                {phase === 'over' ? (
                  <div className="flex items-start justify-center gap-7">
                    {(
                      [
                        ['solved', solved],
                        ['best', Math.max(best, solved)],
                      ] as const
                    ).map(([k, v]) => (
                      <div key={k}>
                        <div className="font-display text-4xl leading-none text-lilac-600 tabular-nums">{v}</div>
                        <div className="mt-1 text-xs text-ink-soft">{k}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed text-ink-soft">
                    A flower is hidden in one bubble of every colour: one in each row and each column, and none touching, not even at a corner. Tap a bubble to fade it, double-tap to reveal a flower. Three wrong guesses and it’s over.
                  </p>
                )}
                <button type="button" onClick={start} className="whitespace-nowrap rounded-full bg-lilac-500 px-4 py-1.5 text-sm font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600">
                  {phase === 'over' ? 'Play again' : 'Play'}
                </button>
              </div>
            </div>
          )}
          {phase === 'play' && <p className="pointer-events-none absolute inset-x-0 bottom-1 text-center text-[0.7rem] text-ink-faint">Tap or swipe to fade · double-tap to reveal a flower</p>}
        </div>
        <span className="sr-only" aria-live="polite">
          {announce}
        </span>
      </div>
    </div>
  )
}
