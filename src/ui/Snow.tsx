import { useEffect, useRef } from 'react'
import { useStore } from '../state/store'

interface Flake {
  x: number
  y: number
  r: number
  fall: number
  sway: number
  phase: number
  a: number
}

/**
 * Gently drifting snow, a seasonal touch. It sits behind the view's contents (bubbles, cards and words all paint over it) and ignores the
 * pointer. Slow, soft and sparse; it stops when the tab is hidden, and is not drawn at all if the device asks for less motion.
 */
export function Snow({ className = '' }: { className?: string }) {
  const on = useStore((s) => s.settings.snow)
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!on || !cv || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    let w = 0
    let h = 0
    let flakes: Flake[] = []
    const make = (top: boolean): Flake => {
      const near = Math.random() // (a few big, close, slightly quicker flakes among many small, far ones)
      return { x: Math.random() * w, y: top ? -10 : Math.random() * h, r: 1 + near * near * 2.6, fall: 10 + near * 22, sway: 6 + Math.random() * 14, phase: Math.random() * 6.28, a: 0.5 + near * 0.45 }
    }
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      w = cv.clientWidth
      h = cv.clientHeight
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const want = Math.min(110, Math.round((w * h) / 9000))
      while (flakes.length < want) flakes.push(make(false))
      flakes.length = Math.min(flakes.length, want)
    }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(cv)
    let raf = 0
    let last = performance.now()
    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      ctx.clearRect(0, 0, w, h)
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i]
        f.y += f.fall * dt
        f.phase += dt * 0.6
        const x = f.x + Math.sin(f.phase) * f.sway
        if (f.y > h + 10) flakes[i] = make(true)
        // (a faint lilac edge so a flake still shows against white, then the white of it)
        ctx.fillStyle = `rgba(150, 120, 210, ${f.a * 0.38})`
        ctx.beginPath()
        ctx.arc(x, f.y, f.r + 1.1, 0, 6.283)
        ctx.fill()
        ctx.fillStyle = `rgba(255, 255, 255, ${f.a})`
        ctx.beginPath()
        ctx.arc(x, f.y, f.r, 0, 6.283)
        ctx.fill()
      }
      raf = requestAnimationFrame(frame)
    }
    const vis = () => {
      cancelAnimationFrame(raf)
      if (document.visibilityState === 'visible') {
        last = performance.now()
        raf = requestAnimationFrame(frame)
      }
    }
    vis()
    document.addEventListener('visibilitychange', vis)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', vis)
      ro.disconnect()
    }
  }, [on])
  if (!on) return null
  return <canvas ref={ref} aria-hidden data-snow className={`pointer-events-none absolute inset-0 -z-[1] h-full w-full ${className}`} />
}
