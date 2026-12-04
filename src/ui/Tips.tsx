import { useEffect, useState } from 'react'
import { today } from '../core/dates'
import { nextTip, tipDue, type Tip } from '../guide/content'
import { useGuide } from '../state/guide'
import { useStore } from '../state/store'
import { Flower } from './Flower'

/** A small hint about something not easy to find, at most one a day and only once the tour has been seen. Never over a dialog or an open task. */
export function TipOfTheDay() {
  const [tip, setTip] = useState<Tip | null>(null)
  const tourDone = useGuide((s) => s.tourDone)
  const running = useGuide((s) => s.running)
  const welcomeOpen = useGuide((s) => s.welcomeOpen)

  const show = (t: Tip | null) => {
    setTip(t)
    if (t) useGuide.getState().tipShown(t.id, today())
  }
  useEffect(() => {
    if (!tourDone || running || welcomeOpen) return
    const id = window.setInterval(() => {
      const g = useGuide.getState()
      const busy = !!useStore.getState().selectedId || !!document.querySelector('[role="dialog"]')
      if (!tip && !busy && tipDue(g, today())) show(nextTip(g.seen))
    }, 4000)
    return () => window.clearInterval(id)
  }, [tourDone, running, welcomeOpen, tip]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!tip) return null
  const more = nextTip(useGuide.getState().seen.concat(tip.id))
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[var(--z-toast)] flex justify-center px-4" style={{ bottom: 'max(5rem, calc(env(safe-area-inset-bottom) + 4.5rem))' }}>
      <div role="status" aria-label="Tip" className="glass glass-strong pop-in pointer-events-auto flex max-w-md items-start gap-3 rounded-3xl p-3.5 shadow-xl shadow-lilac-500/20">
        <span className="mt-0.5 shrink-0">
          <Flower hue={285} size={26} />
        </span>
        <div className="min-w-0">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-ink-faint">Did you know?</p>
          <p className="mt-0.5 text-sm leading-snug text-ink">{tip.text}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <button type="button" onClick={() => setTip(null)} className="font-semibold text-lilac-600 hover:underline">
              Got it
            </button>
            {more && (
              <button type="button" onClick={() => show(more)} className="text-lilac-600 hover:underline">
                Another tip
              </button>
            )}
            <button type="button" onClick={() => { useGuide.getState().setTipsOn(false); setTip(null) }} className="text-xs text-ink-faint hover:underline">
              Stop tips
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
