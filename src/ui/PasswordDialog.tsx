import { useState } from 'react'
import { create } from 'zustand'
import { passwordProblem as weak } from '../core/password'
import { changeMyPassword, MIN_PASSWORD, signOutHere } from '../sync/account'
import { openAuth } from './Account'
import { closeSettings } from './SettingsDialog'
import { useStore } from '../state/store'
import { Modal } from './dialogs'

const usePassword = create<{ open: boolean }>(() => ({ open: false }))
export const openPasswordChange = () => usePassword.setState({ open: true })

const field = 'well w-full rounded-xl px-3 py-2 text-sm'

/** "Change password" (signed in): the current one, then the new one twice. Can sign the account out of its other devices. */
export function PasswordHost() {
  const open = usePassword((s) => s.open)
  const toast = useStore((s) => s.showToast)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [others, setOthers] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const reset = () => {
    setCurrent('')
    setNext('')
    setAgain('')
    setError('')
    setBusy(false)
  }
  const close = () => {
    usePassword.setState({ open: false })
    reset()
  }
  const problem = next.length > 0 ? weak(next) : null
  const mismatch = again.length > 0 && again !== next
  const ready = current.length > 0 && !weak(next) && again === next && next !== current
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      await changeMyPassword(current, next, others)
      close()
      await signOutHere()
      closeSettings()
      toast('Your password is changed. Sign in with the new one.')
      openAuth('in')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The password could not be changed.')
      setBusy(false)
    }
  }
  return (
    <Modal open={open} onClose={close} label="Change password">
      <form onSubmit={submit} className="space-y-3">
        <h3 className="font-display text-xl">Change your password</h3>
        <input className={field} type="password" aria-label="Current password" placeholder="Current password" autoComplete="current-password" autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} />
        <input className={field} type="password" aria-label="New password" placeholder={`New password (${MIN_PASSWORD} or more characters)`} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        {problem && <p className="-mt-1 px-1 text-xs text-danger-ink">{problem}</p>}
        <input className={field} type="password" aria-label="Confirm new password" placeholder="Confirm new password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        {mismatch && <p className="-mt-1 px-1 text-xs text-danger-ink">The two don’t match.</p>}
        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-soft">
          <input type="checkbox" checked={others} onChange={(e) => setOthers(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-lilac-500)]" />
          <span>
            Also sign out my other devices
            <span className="block text-xs text-ink-faint">This device is signed out either way. Nothing is lost: sign in with the new password.</span>
          </span>
        </label>
        {error && (
          <p role="alert" className="rounded-xl bg-rose-soft/50 px-3 py-2 text-sm text-danger-ink">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} className="whitespace-nowrap rounded-full px-4 py-2 text-sm text-ink-soft transition hover:bg-white/70">
            Cancel
          </button>
          <button type="submit" disabled={!ready || busy} className="whitespace-nowrap rounded-full bg-lilac-500 px-5 py-2 text-sm font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600 disabled:opacity-40">
            {busy ? 'One moment…' : 'Change password'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
