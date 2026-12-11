import { useCallback, useEffect, useRef, useState } from 'react'
import { IconChevron } from './icons'

/** A row that scrolls sideways, softly fading at an edge with more beyond it and a small arrow there (tap to scroll that way). */
export const HScrollStrip = ({ children, className = '', label }: { children: React.ReactNode; className?: string; label?: string }) => {
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ left: false, right: false })
  const update = useCallback(() => {
    const el = ref.current
    if (!el) return
    const left = el.scrollLeft > 4
    const right = el.scrollWidth - el.scrollLeft - el.clientWidth > 4
    setEdge((e) => (e.left === left && e.right === right ? e : { left, right }))
  }, [])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    el.addEventListener('scroll', update, { passive: true })
    return () => {
      ro.disconnect()
      el.removeEventListener('scroll', update)
    }
  }, [update])
  const by = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * Math.max(120, (ref.current?.clientWidth ?? 0) * 0.6), behavior: 'smooth' })
  const mask = `linear-gradient(to right, ${edge.left ? 'transparent, #000 1.6rem' : '#000, #000'}, ${edge.right ? '#000 calc(100% - 1.6rem), transparent' : '#000, #000'})`
  const arrow = (dir: 'left' | 'right', show: boolean) => (
    <button
      type="button"
      tabIndex={show ? 0 : -1}
      aria-hidden={!show}
      aria-label={dir === 'left' ? 'Scroll left' : 'Scroll right'}
      onClick={() => by(dir === 'left' ? -1 : 1)}
      className={`absolute top-1/2 z-10 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-lilac-600 shadow transition-opacity ${dir === 'left' ? 'left-0 rotate-180' : 'right-0'} ${show ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
    >
      <IconChevron size={14} />
    </button>
  )
  return (
    <div className="relative">
      <div ref={ref} role="presentation" aria-label={label} className={`scroll-soft overflow-x-auto ${className}`} style={{ maskImage: mask, WebkitMaskImage: mask }}>
        {children}
      </div>
      {arrow('left', edge.left)}
      {arrow('right', edge.right)}
    </div>
  )
}
