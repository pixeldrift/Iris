import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { today } from '../core/dates'
import { TOUR } from '../guide/content'
import { useGuide } from '../state/guide'
import { useStore } from '../state/store'
import { useIsMobile } from './useMedia'

const PAD = 6
const CARD_W = 320

/** Where things were before the tour moved them, to put them back when it ends. */
let before: { view: ReturnType<typeof useStore.getState>['view']; scope: ReturnType<typeof useStore.getState>['scope'] } | null = null

/**
 * The first-run tour: a few cards, each pointing at the real thing on screen (it opens the phone's menu and shows a group's filter on the way,
 * and puts everything back when it ends). Starts once, after the welcome; the same tour can be played again from Settings.
 */
export function Tour() {
  const running = useGuide((s) => s.running)
  const step = useGuide((s) => s.step)
  const go = useGuide((s) => s.go)
  const end = useGuide((s) => s.end)
  const mobile = useIsMobile()
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [filtered, setFiltered] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const [cardH, setCardH] = useState(200)
  const s = TOUR[Math.min(step, TOUR.length - 1)]

  const finish = () => {
    const st = useStore.getState()
    st.setSidebar(false)
    if (before) {
      st.setView(before.view)
      st.setScope(before.scope)
      st.setSidebar(false)
    }
    before = null
    end()
    // (tips begin tomorrow: not on top of the tour)
    useGuide.setState({ lastTip: today() })
  }

  // starting: remember where things were, and show one group's filter for the steps that talk about it
  useEffect(() => {
    if (!running) return
    const st = useStore.getState()
    before = { view: st.view, scope: st.scope }
    if (st.scope.type === 'contacts') st.setScope({ type: 'all' })
  }, [running])

  // each step: put the app where it needs to be, then follow the thing it points at (the menu slides, so keep measuring a moment)
  useEffect(() => {
    if (!running) return
    const st = useStore.getState()
    if (s.id === 'groups' || s.id === 'breadcrumb') {
      const folder = st.folders.find((f) => !f.parentId && st.tasks.some((t) => !t.archived && t.folderIds.includes(f.id)))
      if (s.id === 'groups' && folder && st.scope.type === 'all') st.setScope({ type: 'folder', id: folder.id })
    }
    if (s.id === 'hello' && st.scope.type !== 'all') st.setScope({ type: 'all' })
    setFiltered(useStore.getState().scope.type !== 'all')
    // (a click on a group or day closes the phone's menu: so it is opened after, not before)
    st.setSidebar(!!s.menu && mobile)
    let raf = 0
    const t0 = performance.now()
    const measure = () => {
      const el = s.target ? document.querySelector<HTMLElement>(s.target) : null
      setRect(el ? el.getBoundingClientRect() : null)
      if (performance.now() - t0 < 900) raf = requestAnimationFrame(measure)
    }
    const el = s.target ? document.querySelector<HTMLElement>(s.target) : null
    el?.scrollIntoView({ block: mobile ? 'start' : 'nearest' })
    measure()
    const again = () => {
      cancelAnimationFrame(raf)
      measure()
    }
    window.addEventListener('resize', again)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', again)
    }
  }, [running, step, mobile]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (card.current) setCardH(card.current.offsetHeight)
  }, [step, running, rect])

  useEffect(() => {
    if (!running) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        if (step >= TOUR.length - 1) finish()
        else go(step + 1)
      } else if (e.key === 'ArrowLeft' && step > 0) go(step - 1)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [running, step]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (running) card.current?.querySelector<HTMLElement>('[data-next]')?.focus()
  }, [running, step])

  if (!running) return null
  const vw = window.innerWidth
  const vh = window.innerHeight
  const last = step >= TOUR.length - 1
  const w = Math.min(CARD_W, vw - 24)
  let pos: React.CSSProperties
  if (!rect) pos = { left: (vw - w) / 2, top: Math.max(12, (vh - cardH) / 2) }
  else if (mobile) pos = { left: (vw - w) / 2, top: vh - cardH - 16 }
  else if (rect.width > vw * 0.4 || rect.top < 90) pos = { left: Math.min(Math.max(12, rect.left), vw - w - 12), top: rect.bottom + PAD + 14 }
  else pos = { left: Math.min(rect.right + PAD + 14, vw - w - 12), top: Math.min(Math.max(12, rect.top), vh - cardH - 12) }

  return (
    <div className="fixed inset-0" style={{ zIndex: 137 }} role="presentation" data-tour-layer>
      {rect ? <div aria-hidden className="pointer-events-none fixed rounded-2xl ring-2 ring-white/90 transition-all duration-300" style={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2, boxShadow: '0 0 0 9999px rgb(40 24 64 / 0.5)' }} /> : <div aria-hidden className="fixed inset-0 bg-[rgb(40_24_64/0.5)]" />}
      <div ref={card} role="dialog" aria-modal="true" aria-label="Tour" className="glass glass-strong fixed rounded-3xl p-4 shadow-2xl" style={{ width: w, ...pos }}>
        <p className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-ink-faint">
          {step + 1} of {TOUR.length}
        </p>
        <h2 className="mt-1 font-display text-xl italic">{s.title}</h2>
        <p className="mt-1.5 text-sm leading-snug text-ink-soft">{s.body({ filtered })}</p>
        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={finish} className="rounded-full px-3 py-1.5 text-sm text-ink-soft transition hover:bg-white/70">
            {last ? 'Close' : 'Skip'}
          </button>
          <span className="flex-1" />
          {step > 0 && (
            <button type="button" onClick={() => go(step - 1)} className="rounded-full border border-lilac-300 bg-white/60 px-3.5 py-1.5 text-sm font-medium text-lilac-700 transition hover:bg-white">
              Back
            </button>
          )}
          <button type="button" data-next onClick={() => (last ? finish() : go(step + 1))} className="rounded-full bg-lilac-500 px-4 py-1.5 text-sm font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600">
            {last ? 'Done' : step === 0 ? 'Show me' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Start the tour once, after the welcome is out of the way (and not while something else is open over the app). */
export function TourStarter() {
  const welcomeOpen = useGuide((s) => s.welcomeOpen)
  const tourDone = useGuide((s) => s.tourDone)
  useEffect(() => {
    if (tourDone || welcomeOpen) return
    // (a moment for the welcome to appear first when the account check is still going)
    const t = window.setTimeout(() => {
      const g = useGuide.getState()
      if (!g.tourDone && !g.welcomeOpen && !g.running) g.start()
    }, 1800)
    return () => window.clearTimeout(t)
  }, [tourDone, welcomeOpen])
  return null
}
