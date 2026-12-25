import { forwardRef, useEffect, useState } from 'react'
import { backdropLook, OVERSIZE, slotFor, type BackdropView } from '../core/backdrop'
import { useStore } from '../state/store'
import { fullUrl } from '../sync/images'

/** The photo chosen for a view (once its picture has been found), and how soft it is to be. */
export function useBackdrop(view: BackdropView) {
  const slot = useStore((s) => slotFor(s.settings.backdrops, view))
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    let timer = 0
    setUrl(null)
    // a choice that arrived from another device can beat its picture to the account: look again for a while
    const find = (tries: number) => {
      if (!slot.id) return
      void fullUrl(slot.id).then((u) => {
        if (!live) return
        if (u) setUrl(u)
        else if (tries < 12) timer = window.setTimeout(() => find(tries + 1), 5000)
      })
    }
    find(0)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [slot.id])
  return { url: slot.id ? url : null, look: backdropLook(slot.clarity) }
}

/**
 * A photo behind a view: blurred and muted, under the same lilac wash the rest of the app has, so it reads as a soft colour field and never
 * fights the bubbles and words. It stays put as the view is moved (the view's own code drifts it a little through the ref: see `parallax`).
 */
export const Backdrop = forwardRef<HTMLDivElement, { view: BackdropView; transform?: string }>(function Backdrop({ view, transform }, ref) {
  const { url, look } = useBackdrop(view)
  // (panels blur what is behind them only while a photo is there to soften)
  useEffect(() => {
    if (!url) return
    document.documentElement.dataset.photo = ''
    return () => void delete document.documentElement.dataset.photo
  }, [url])
  if (!url) return null
  const a = look.veil
  return (
    <div aria-hidden data-backdrop={view} className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[inherit]">
      <div
        ref={ref}
        className="absolute"
        style={{ inset: `-${OVERSIZE * 100}%`, backgroundImage: `url("${url}")`, backgroundSize: 'cover', backgroundPosition: 'center', filter: `blur(${look.blur}px) saturate(${look.saturate})`, transform, willChange: 'transform' }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(70% 60% at 30% 20%, rgba(255,255,255,${(a * 0.5).toFixed(2)}), transparent 70%), linear-gradient(165deg, rgb(var(--lr-200) / ${a}), rgb(var(--lr-300) / ${(a * 0.9).toFixed(2)}) 45%, rgb(var(--lr-400) / ${(a * 0.8).toFixed(2)}))` }}
      />
    </div>
  )
})
