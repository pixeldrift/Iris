import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { IconCheck } from '../icons'
import { menuFor } from './items'
import { keepsNative, resolveTarget, type CtxTarget } from './targets'

export type MenuItem = {
  label: string
  /** Shown in front of the label. */
  icon?: React.ReactNode
  /** A checkbox in the icon's place, ticked or not; pressing it keeps the menu open and shows the new state. */
  checkbox?: boolean
  run?: () => void
  danger?: boolean
  checked?: boolean
  /** A group of choices that opens in place under the item. */
  sub?: MenuItem[]
  /** Or anything else that opens in place (a grid of colours); it gets a way to close the menu. */
  panel?: (close: () => void) => React.ReactNode
} | 'sep'

const useMenu = create<{ at: { x: number; y: number } | null; items: MenuItem[]; target: CtxTarget | null }>(() => ({ at: null, items: [], target: null }))
export const closeContextMenu = () => useMenu.setState({ at: null, items: [], target: null })

/** Whether the last pointer was a finger: a long press on a touch screen already means "pick up", so it never opens this menu. */
let lastPointer = 'mouse'

/** Right-click (or the Menu key, or Shift+F10) on a task, group, person or day gives a short menu of what you would do next. Shift+right-click keeps the browser's own. */
export function ContextMenuHost() {
  const { at, items } = useMenu()
  useEffect(() => {
    const pd = (e: PointerEvent) => (lastPointer = e.pointerType)
    const cm = (e: MouseEvent) => {
      if (e.shiftKey || lastPointer === 'touch') return
      const el = e.target as Element | null
      if (!el?.closest || keepsNative(el)) return
      const t = resolveTarget(el)
      if (!t) return
      const list = menuFor(t)
      if (!list.length) return
      e.preventDefault()
      useMenu.setState({ at: { x: e.clientX, y: e.clientY }, items: list, target: t })
    }
    window.addEventListener('pointerdown', pd, true)
    window.addEventListener('contextmenu', cm)
    return () => {
      window.removeEventListener('pointerdown', pd, true)
      window.removeEventListener('contextmenu', cm)
    }
  }, [])
  return at ? <Menu at={at} items={items} /> : null
}

function Menu({ at, items }: { at: { x: number; y: number }; items: MenuItem[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [pos, setPos] = useState({ left: at.x, top: at.y })
  // keep the whole menu on screen
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const w = el.offsetWidth
    const h = el.offsetHeight
    setPos({ left: Math.max(8, Math.min(at.x, window.innerWidth - w - 8)), top: Math.max(8, Math.min(at.y, window.innerHeight - h - 8)) })
  }, [at, open])
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const down = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) closeContextMenu()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return closeContextMenu()
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      const all = [...(box.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
      if (!all.length) return
      e.preventDefault()
      const i = all.indexOf(document.activeElement as HTMLElement)
      all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus()
    }
    const away = () => closeContextMenu()
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('keydown', key)
    window.addEventListener('wheel', away, { passive: true })
    window.addEventListener('resize', away)
    window.addEventListener('blur', away)
    window.addEventListener('contextmenu', away, true) // (the one that opens the next menu comes after this and replaces it)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('keydown', key)
      window.removeEventListener('wheel', away)
      window.removeEventListener('resize', away)
      window.removeEventListener('blur', away)
      window.removeEventListener('contextmenu', away, true)
    }
  }, [])
  const row = 'flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm outline-none transition focus-visible:bg-lilac-100/80 hover:bg-lilac-100/80'
  const item = (it: Exclude<MenuItem, 'sep'>, nested = false) => (
    <button
      key={it.label}
      role={it.checkbox === undefined ? 'menuitem' : 'menuitemcheckbox'}
      aria-checked={it.checkbox}
      type="button"
      onClick={() => {
        if (it.sub || it.panel) return setOpen((o) => (o === it.label ? null : it.label))
        it.run?.()
        // a checkbox stays put and shows its new state; anything else closes the menu
        if (it.checkbox !== undefined) {
          const t = useMenu.getState().target
          if (t) window.setTimeout(() => useMenu.setState({ items: menuFor(t) }), 0)
        } else closeContextMenu()
      }}
      className={`${row} ${nested ? 'pl-5' : ''} ${it.danger ? 'text-danger-ink hover:!bg-rose-soft/70' : ''}`}
    >
      <span aria-hidden className="grid h-5 w-5 shrink-0 place-items-center text-ink-soft">
        {it.checkbox !== undefined ? (
          <span className={`well-circle grid h-[1.05rem] w-[1.05rem] place-items-center rounded-full ${it.checkbox ? 'is-on text-white' : 'ring-1 ring-lilac-400/70'}`}>{it.checkbox && <IconCheck size={11} />}</span>
        ) : (
          it.icon
        )}
      </span>
      <span className="flex-1">{it.label}</span>
      {it.checked && <span aria-hidden>✓</span>}
      {(it.sub || it.panel) && <span aria-hidden className="text-ink-faint">{open === it.label ? '▾' : '▸'}</span>}
    </button>
  )
  return createPortal(
    <div
      ref={box}
      role="menu"
      data-popover
      data-pop
      style={{ left: pos.left, top: pos.top, maxHeight: 'calc(100vh - 16px)' }}
      onContextMenu={(e) => e.preventDefault()}
      className="glass glass-strong pop-in fixed z-[var(--z-popover)] min-w-[12.5rem] max-w-[18rem] overflow-y-auto rounded-2xl p-1.5"
    >
      {items.map((it, i) =>
        it === 'sep' ? (
          <div key={`s${i}`} role="separator" className="mx-2 my-1 h-px bg-white/70" />
        ) : (
          <div key={it.label}>
            {item(it)}
            {it.sub && open === it.label && <div className="max-h-56 overflow-y-auto">{it.sub.map((s) => (s === 'sep' ? null : item(s, true)))}</div>}
            {it.panel && open === it.label && <div className="px-2 pb-1.5 pt-0.5">{it.panel(closeContextMenu)}</div>}
          </div>
        ),
      )}
    </div>,
    document.body,
  )
}
