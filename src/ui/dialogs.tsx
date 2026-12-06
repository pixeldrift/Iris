import { ScrollFade } from './ScrollFade'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { useExit } from './anim'
import { IconChevronDown } from './icons'
import { MenuItem, Popover } from './Popover'
import { SegmentedToggle } from './SegmentedToggle'

interface ConfirmSpec {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  /** Extra choices tucked behind a twirl-down: each is a pick-one row, answered by option id. */
  options?: { id: string; label: string; choices: { id: string; label: string }[]; value: string; hint?: string; pick?: { when: string; id: string; label: string; choices: { id: string; label: string }[] } }[]
}

interface DialogState {
  spec: (ConfirmSpec & { resolve: (ok: Record<string, string> | null) => void }) | null
  open: boolean
}

const useDialog = create<DialogState>(() => ({ spec: null, open: false }))

/** Styled replacement for window.confirm. Resolves true when confirmed. */
export function askConfirm(spec: ConfirmSpec): Promise<boolean> {
  return askChoices(spec).then((r) => r !== null)
}

/** A confirmation that may carry extra choices: resolves with each option's picked id, or null when cancelled. */
export function askChoices(spec: ConfirmSpec): Promise<Record<string, string> | null> {
  return new Promise((resolve) => {
    useDialog.setState({ spec: { ...spec, resolve }, open: true })
  })
}

function close(ok: Record<string, string> | null) {
  const s = useDialog.getState().spec
  useDialog.setState({ open: false })
  s?.resolve(ok)
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/**
 * What every modal box does for the keyboard, shared so the ones with their own look (the calendar's day panel, the new-item sheet)
 * behave like `Modal`: Tab and Shift+Tab stay inside, focus goes into the box when it opens (unless something inside already took it)
 * and back to where it was when it closes. `onEscape`, when given, closes it on Escape (boxes that handle Escape themselves leave it out).
 */
/** The open boxes, oldest first: only the newest answers the keyboard (a box opened over another one, such as Change password over Settings, must not have Tab pulled back into the one underneath). */
const openBoxes: object[] = []

export function useDialogKeys(panel: React.RefObject<HTMLElement | null>, active: boolean, onEscape?: () => void) {
  const closer = useRef(onEscape)
  closer.current = onEscape // (a new function each render must not restart this: focus would jump)
  // taken before anything inside the box can grab focus (a layout effect runs ahead of every ordinary one)
  const was = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (active) was.current = document.activeElement as HTMLElement | null
  }, [active])
  useEffect(() => {
    if (!active) return
    const me = {}
    openBoxes.push(me)
    const onKey = (e: KeyboardEvent) => {
      if (openBoxes[openBoxes.length - 1] !== me) return
      if (e.key === 'Escape' && closer.current) return e.stopPropagation(), closer.current()
      if (e.key !== 'Tab' || !panel.current) return
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      if (!items.length) return e.preventDefault()
      const first = items[0]
      const last = items[items.length - 1]
      const at = document.activeElement
      if (!panel.current.contains(at)) (e.preventDefault(), first.focus())
      else if (e.shiftKey && at === first) (e.preventDefault(), last.focus())
      else if (!e.shiftKey && at === last) (e.preventDefault(), first.focus())
    }
    window.addEventListener('keydown', onKey, true)
    // something inside may have taken focus itself (a field with autofocus): otherwise the box does, so a screen reader reads it out
    const t = window.setTimeout(() => panel.current && !panel.current.contains(document.activeElement) && panel.current.focus({ preventScroll: true }), 30)
    return () => {
      openBoxes.splice(openBoxes.indexOf(me), 1)
      window.clearTimeout(t)
      window.removeEventListener('keydown', onKey, true)
      const back = was.current
      if (back && back.isConnected) back.focus({ preventScroll: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])
}

/** Generic centered modal with a springy pop-in/out. */
export function Modal({
  open,
  onClose,
  onDismiss,
  children,
  label,
  wide,
  footer,
  header,
  crop = null,
}: {
  open: boolean
  onClose: () => void
  /** Tapping outside the box (Escape and the buttons use `onClose`): a dialog that is editing something saves it here instead of throwing it away. */
  onDismiss?: () => void
  children: React.ReactNode
  label: string
  wide?: boolean
  /** Save / Cancel / Delete and the like: pinned to the bottom of the dialog, so they never scroll away with the content. */
  footer?: React.ReactNode
  /** A title row pinned to the top while the content scrolls beneath it (fading out, with an arrow hint). */
  header?: React.ReactNode
  /** Shrink the dialog to just this box (insets from its own edges, px) so what a control changes behind it can be watched; null grows it back out. */
  crop?: { top: number; right: number; bottom: number; left: number } | null
}) {
  const { mounted, closing } = useExit(open)
  // Cropping is a clip, so nothing inside moves. It starts from "no crop" so the shrink animates, and lingers on release so the growth does.
  const [clipping, setClipping] = useState(false)
  const [live, setLive] = useState<typeof crop>(null)
  useEffect(() => {
    if (crop) {
      setClipping(true)
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setLive(crop)))
      return () => cancelAnimationFrame(id)
    }
    setLive(null)
    const t = window.setTimeout(() => setClipping(false), 420)
    return () => window.clearTimeout(t)
  }, [crop])
  const peek = !!crop || clipping
  const panel = useRef<HTMLDivElement>(null)
  useDialogKeys(panel, open, onClose)
  if (!mounted) return null
  return (
    <div
      className={`fixed inset-0 z-[var(--z-modal)] grid place-items-center py-3 transition-[opacity,padding,background-color,backdrop-filter] duration-200 ease-out ${peek ? 'bg-transparent' : 'bg-ink/15 backdrop-blur-[3px]'} ${closing ? 'opacity-0' : 'opacity-100'}`}
      style={{ paddingBottom: 'calc(var(--kb, 0px) + 0.75rem)', paddingLeft: 'max(1rem, var(--safe-l))', paddingRight: 'max(1rem, var(--safe-r))' }}
      onPointerDown={(e) => e.target === e.currentTarget && (onDismiss ?? onClose)()}
    >
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`outline-none glass glass-strong w-full ${wide ? 'max-w-md' : 'max-w-sm'} max-h-full rounded-[2rem] ${header ? 'flex h-full flex-col overflow-hidden' : footer ? 'flex flex-col overflow-hidden' : 'overflow-y-auto p-5'} ${closing ? 'pop-out' : 'pop-in'}`}
        style={clipping ? { clipPath: live ? `inset(${live.top}px ${live.right}px ${live.bottom}px ${live.left}px round 1.25rem)` : 'inset(0px 0px 0px 0px round 2rem)', transition: 'clip-path 0.4s cubic-bezier(0.34, 1.2, 0.5, 1)' } : undefined}
      >
        {header ? (
          <>
            <div className="shrink-0 px-5 pb-1 pt-5">{header}</div>
            <ScrollFade className="px-5 pb-5 pt-1">{children}</ScrollFade>
          </>
        ) : footer ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-3 pt-5">{children}</div>
            <div className="shrink-0 border-t border-white/60 px-5 py-3">{footer}</div>
          </>
        ) : (
          children
        )}
      </div>
    </div>
  )
}

/** A small drop-down: a field that opens a list under it. */
function PickBox({ pick, value, onChange }: { pick: { label: string; choices: { id: string; label: string }[] }; value: string | undefined; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const chosen = pick.choices.find((c) => c.id === value)
  return (
    <div className="mt-1.5">
      <button ref={btn} type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={pick.label} onClick={() => setOpen((o) => !o)} className="well flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-sm text-ink">
        <span className={chosen ? '' : 'text-ink-faint'}>{chosen?.label ?? pick.label}</span>
        <span className="text-ink-faint">▾</span>
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchor={btn} matchAnchor className="max-h-56 p-1">
        {pick.choices.map((c) => (
          <MenuItem key={c.id} active={c.id === value} onClick={() => (onChange(c.id), setOpen(false))}>
            {c.label}
          </MenuItem>
        ))}
      </Popover>
    </div>
  )
}

export function DialogHost() {
  const { spec, open } = useDialog()
  const [more, setMore] = useState(false)
  const [picked, setPicked] = useState<Record<string, string>>({})
  useEffect(() => {
    if (open) {
      setMore(false)
      setPicked(Object.fromEntries((spec?.options ?? []).flatMap((o) => [[o.id, o.value], ...(o.pick?.choices[0] ? [[o.pick.id, o.pick.choices[0].id]] : [])])))
    }
  }, [open, spec])
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (open) window.setTimeout(() => ref.current?.focus(), 60)
  }, [open])
  if (!spec) return null
  return (
    <Modal open={open} onClose={() => close(null)} label={spec.title}>
      <h3 className="font-display text-xl">{spec.title}</h3>
      {spec.message && !more && <p className="mt-1.5 text-sm text-ink-soft">{spec.message}</p>}
      {spec.options && (
        <>
          <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className="mt-2 flex items-center gap-1 rounded-full px-2 py-1 text-xs text-ink-soft transition hover:bg-white/60 hover:text-ink">
            <span className={`transition-transform ${more ? 'rotate-180' : ''}`}>
              <IconChevronDown size={13} />
            </span>
            {more ? 'Fewer options' : 'More options'}
          </button>
          {more && (
            <div className="mt-1 space-y-3">
              {spec.options.map((o) => (
                <div key={o.id}>
                  <div className="mb-1 text-xs font-medium text-ink-soft">{o.label}</div>
                  <SegmentedToggle label={o.label} options={o.choices} value={picked[o.id] ?? o.value} onChange={(v) => setPicked((p) => ({ ...p, [o.id]: v }))} />
                  {o.pick && picked[o.id] === o.pick.when && <PickBox pick={o.pick} value={picked[o.pick.id]} onChange={(v) => setPicked((p) => ({ ...p, [o.pick!.id]: v }))} />}
                  {o.hint && <div className="mt-1 text-[0.7rem] text-ink-faint">{o.hint}</div>}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={() => close(null)} className="rounded-full px-4 py-2 text-sm text-ink-soft transition hover:bg-white/70">
          {spec.cancelLabel ?? 'Keep it'}
        </button>
        <button
          ref={ref}
          onClick={() => close(picked)}
          className={`rounded-full px-5 py-2 text-sm font-medium text-white shadow-md transition hover:brightness-105 ${
            spec.danger ? 'bg-danger shadow-danger/30' : 'bg-lilac-500 shadow-lilac-500/30'
          }`}
        >
          {spec.confirmLabel ?? 'OK'}
        </button>
      </div>
    </Modal>
  )
}
