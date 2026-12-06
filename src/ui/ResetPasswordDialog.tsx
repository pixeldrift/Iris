import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { authClient } from '../sync/auth'
import { passwordProblem as weak } from '../core/password'
import { MIN_PASSWORD } from '../sync/account'
import { useStore } from '../state/store'
import { Modal } from './dialogs'

const useReset = create<{ open: boolean; email: string }>(() => ({ open: false, email: '' }))
/** "Forgot password?": a code is emailed, and with it a new password can be chosen. */
export const openPasswordReset = (email = '') => useReset.setState({ open: true, email })

const field = 'well w-full rounded-xl px-3 py-2 text-sm'
const network = (e: unknown) => /failed to fetch|network|load failed|offline/i.test(String((e as Error)?.message ?? '')) || navigator.onLine === false

/** Email a code for choosing a new password. (It answers the same whether or not the address has an account.) */
async function sendResetCode(email: string) {
  try {
    const res = await authClient.emailOtp.sendVerificationOtp({ email, type: 'forget-password' })
    if (res?.error) throw new Error(res.error.message || 'Could not send the code.')
  } catch (e) {
    if (network(e)) throw new Error('Couldn’t reach Lilac. Check your connection and try again.')
    throw e instanceof Error ? e : new Error('Could not send the code.')
  }
}

const explain = (message?: string) => (/expired/i.test(message ?? '') ? 'That code has expired. Send a new one.' : /too short|weak/i.test(message ?? '') ? `Use at least ${MIN_PASSWORD} characters.` : 'That code isn’t right. Check it and try again.')

export function ResetPasswordHost({ onDone }: { onDone: (email: string) => void }) {
  const { open, email: start } = useReset()
  const toast = useStore((s) => s.showToast)
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => {
    if (open) {
      setStep('email')
      setEmail(start)
      setCode('')
      setNext('')
      setAgain('')
      setError('')
      setNote('')
      setBusy(false)
    }
  }, [open, start])
  const close = () => useReset.setState({ open: false })

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy || !email.trim()) return
    setBusy(true)
    setError('')
    try {
      await sendResetCode(email.trim())
      setStep('code')
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(false)
  }
  const ready = code.trim().length >= 4 && !weak(next) && again === next
  const problem = next.length > 0 ? weak(next) : null
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      const res = await authClient.emailOtp.resetPassword({ email: email.trim(), otp: code.trim(), password: next })
      if (res?.error) setError(explain(res.error.message))
      else {
        close()
        toast('Your password is changed. Sign in with it.')
        onDone(email.trim())
      }
    } catch (err) {
      setError(network(err) ? 'Couldn’t reach Lilac. Check your connection and try again.' : explain((err as Error)?.message))
    }
    setBusy(false)
  }
  const mismatch = again.length > 0 && again !== next
  return (
    <Modal open={open} onClose={close} label="Reset your password">
      {step === 'email' ? (
        <form onSubmit={send} className="space-y-3">
          <h3 className="font-display text-xl">Forgot your password?</h3>
          <p className="-mt-1 text-sm text-ink-soft">Enter your email and we’ll send a code to choose a new one.</p>
          <input className={field} type="email" required aria-label="Email" placeholder="Email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && (
            <p role="alert" className="rounded-xl bg-rose-soft/50 px-3 py-2 text-sm text-danger-ink">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} className="whitespace-nowrap rounded-full px-4 py-2 text-sm text-ink-soft transition hover:bg-white/70">
              Cancel
            </button>
            <button type="submit" disabled={busy || !email.trim()} className="whitespace-nowrap rounded-full bg-lilac-500 px-5 py-2 text-sm font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600 disabled:opacity-40">
              {busy ? 'Sending…' : 'Send code'}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={save} className="space-y-3">
          <h3 className="font-display text-xl">Choose a new password</h3>
          <p className="-mt-1 text-sm text-ink-soft">
            If <span className="text-ink">{email}</span> has an account, a code is on its way. It can take a minute, and it may be in spam.
          </p>
          <input className={`${field} text-center text-lg tracking-[0.3em]`} inputMode="numeric" autoComplete="one-time-code" aria-label="Code" placeholder="000000" autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\s/g, ''))} />
          <input className={field} type="password" aria-label="New password" placeholder={`New password (${MIN_PASSWORD} or more characters)`} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          <input className={field} type="password" aria-label="Confirm new password" placeholder="Confirm new password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          {problem && <p className="-mt-1 px-1 text-xs text-danger-ink">{problem}</p>}
          {mismatch && <p className="-mt-1 px-1 text-xs text-danger-ink">The two don’t match.</p>}
          {error && (
            <p role="alert" className="rounded-xl bg-rose-soft/50 px-3 py-2 text-sm text-danger-ink">
              {error}
            </p>
          )}
          {note && (
            <p role="status" className="text-sm text-lilac-700">
              {note}
            </p>
          )}
          <p className="text-center text-sm text-ink-soft">
            Nothing arrived?{' '}
            <button
              type="button"
              className="font-medium text-lilac-700 underline-offset-2 hover:underline"
              onClick={async () => {
                setError('')
                try {
                  await sendResetCode(email.trim())
                  setNote('A new code is on its way.')
                } catch (err) {
                  setError((err as Error).message)
                }
              }}
            >
              Send a new code
            </button>
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} className="whitespace-nowrap rounded-full px-4 py-2 text-sm text-ink-soft transition hover:bg-white/70">
              Cancel
            </button>
            <button type="submit" disabled={!ready || busy} className="whitespace-nowrap rounded-full bg-lilac-500 px-5 py-2 text-sm font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600 disabled:opacity-40">
              {busy ? 'One moment…' : 'Change password'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
