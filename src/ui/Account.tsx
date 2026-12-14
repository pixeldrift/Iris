import { useEffect, useRef, useState } from 'react'
import { Tip } from './Tip'
import { create } from 'zustand'
import { accountsConfigured, authClient } from '../sync/auth'
import { passwordProblem } from '../core/password'
import { startConnect } from '../sync/connect'
import { forgetAccountData, startSync, syncNow, useSync } from '../sync/engine'
import { ConnectHost } from './ConnectDialogs'
import { ShareDialog } from './ShareDialog'
import { useUnread } from './useUnread'
import { acceptToken, startShare } from '../sync/share'
import { openNotices } from './notices'
import { openVerify, sendCode, VerifyDialog } from './VerifyDialog'
import { openPasswordReset, ResetPasswordHost } from './ResetPasswordDialog'
import { Welcome } from './Welcome'
import { askConfirm, Modal } from './dialogs'
import { IconBell, IconFeedback, IconGear, IconPerson, IconRepeat, IconSignOut } from './icons'
import { openPerson } from './PeopleDialogs'
import { Popover } from './Popover'
import { openSettings } from './SettingsDialog'
import { openFeedback } from './FeedbackDialog'
import { useStore } from '../state/store'

const useAuthDialog = create<{ open: boolean; mode: 'in' | 'up'; email: string }>(() => ({ open: false, mode: 'in', email: '' }))
export const openAuth = (mode: 'in' | 'up' = 'in', email = '') => useAuthDialog.setState({ open: true, mode, email })
const closeAuth = () => useAuthDialog.setState({ open: false })

/** Starts and stops syncing as someone signs in and out, and hosts the sign-in dialog. */
export function AccountHost() {
  return accountsConfigured ? <AccountSync /> : null
}

function AccountSync() {
  const { data, isPending: pending } = authClient.useSession()
  const userId = data?.user.id ?? null
  const ensureMe = useStore((s) => s.ensureMe)
  useEffect(() => {
    // your own entry in the address book, made from your account (the same on every device)
    if (data?.user) ensureMe({ id: data.user.id, name: data.user.name, email: data.user.email })
  }, [data?.user?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (userId ? startSync(userId) : undefined), [userId])
  // connections: requests and acceptances arrive on a regular check, and your own details are offered to your connections
  useEffect(() => (userId ? startConnect() : undefined), [userId])
  // shared groups: who is in them, invitations, and news (including a link someone sent you: /?join=...)
  useEffect(() => (userId ? startShare() : undefined), [userId])
  const showToast = useStore((s) => s.showToast)
  // a link from an invitation email carries the address it was sent to: offer to make an account with it filled in
  useEffect(() => {
    if (pending || data) return
    const e = new URLSearchParams(location.search).get('email')
    if (e && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) openAuth('up', e)
  }, [pending, !!data]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!userId) return
    const q = new URLSearchParams(location.search)
    const token = q.get('join')
    if (!token) {
      if (q.has('email')) history.replaceState(null, '', location.pathname) // an invitation link for someone now signed in: tidy the address bar
      return
    }
    history.replaceState(null, '', location.pathname)
    acceptToken(token).then((r) => showToast(`You joined “${r.name}”.`), (e) => showToast((e as Error).message))
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <AuthDialog />
      <Welcome signedOut={!pending && !data} onSignIn={() => openAuth('in')} onCreate={() => openAuth('up')} />
      <ConnectHost />
      <ShareDialog />
      <VerifyDialog onSignIn={() => openAuth('in')} />
      <ResetPasswordHost onDone={() => openAuth('in')} />
    </>
  )
}

const field = 'well w-full rounded-xl px-3 py-2 text-sm'

function AuthDialog() {
  const { open, mode, email: preset } = useAuthDialog()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [canConfirm, setCanConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) {
      setError('')
      setCanConfirm(false)
      setPassword('')
      setAgain('')
      if (preset) setEmail(preset)
    }
  }, [open, mode, preset])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (mode === 'up') {
      const why = passwordProblem(password, { email, name })
      if (why) return setError(why)
      if (again !== password) return setError('The two passwords don’t match.')
    }
    setBusy(true)
    setError('')
    try {
      const res =
        mode === 'in'
          ? await authClient.signIn.email({ email: email.trim(), password })
          : await authClient.signUp.email({ name: name.trim() || email.split('@')[0], email: email.trim(), password })
      if (res.error) {
        const unconfirmed = /verif|confirm/i.test(res.error.message ?? '')
        setError(unconfirmed ? 'Please confirm your email first.' : res.error.message || 'Something went wrong. Try again.')
        setCanConfirm(unconfirmed)
      }
      else if (mode === 'up' && !(res.data as { token?: string | null } | null)?.token) {
        // the account needs its email confirmed before it can sign in: the service has emailed a code
        closeAuth()
        openVerify(email.trim(), 'signin')
      } else closeAuth()
    } catch (err) {
      // the client throws on a refused sign-in too, so only a failed network call is a connection problem
      const msg = String((err as Error)?.message ?? '')
      if (/failed to fetch|network|load failed|offline/i.test(msg) || navigator.onLine === false) setError('Couldn’t reach Lilac. Check your connection and try again.')
      else if (/verif|confirm/i.test(msg)) {
        setError('Please confirm your email first.')
        setCanConfirm(true)
      } else setError(msg || 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={closeAuth}
      label={mode === 'in' ? 'Sign in' : 'Create account'}
      footer={
        <button type="submit" form="auth-form" disabled={busy} className="w-full rounded-full bg-lilac-500 px-5 py-2.5 text-sm font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600 disabled:opacity-50">
          {busy ? 'One moment…' : mode === 'in' ? 'Sign in' : 'Create account'}
        </button>
      }
    >
      <form id="auth-form" onSubmit={submit} className="space-y-3">
        <h3 className="font-display text-xl">{mode === 'in' ? 'Welcome back' : 'Create your account'}</h3>
        <p className="-mt-1 text-xs text-ink-soft">
          {mode === 'in' ? 'Sign in to bring your pond to this device.' : 'Your groups, tasks and people on this device are added to it, then kept in sync everywhere you sign in.'}
        </p>
        {mode === 'up' && <input className={field} placeholder="Your name" aria-label="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
        <input className={field} type="email" required placeholder="Email" aria-label="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        <input
          className={field}
          type="password"
          required
          minLength={8}
          aria-label="Password"
          placeholder={mode === 'in' ? 'Password' : 'Password (8 or more characters)'}
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {mode === 'up' && <input className={field} type="password" required aria-label="Confirm password" placeholder="Confirm password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />}
        {mode === 'in' && (
          <p className="-mt-1 text-right text-xs">
            <button
              type="button"
              onClick={() => {
                closeAuth()
                openPasswordReset(email.trim())
              }}
              className="text-lilac-700 underline-offset-2 hover:underline"
            >
              Forgot password?
            </button>
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-rose-soft/50 px-3 py-2 text-sm text-danger-ink">
            {error}
          </p>
        )}
        {canConfirm && (
          <button
            type="button"
            className="w-full rounded-full border border-lilac-300 bg-lilac-100/70 px-4 py-2 text-sm font-medium text-lilac-700 transition hover:bg-lilac-100"
            onClick={async () => {
              await sendCode(email.trim()).catch(() => undefined)
              closeAuth()
              openVerify(email.trim(), 'signin')
            }}
          >
            Email me a confirmation code
          </button>
        )}
        <p className="text-center text-sm text-ink-soft">
          {mode === 'in' ? 'New here? ' : 'Already have an account? '}
          <button type="button" onClick={() => openAuth(mode === 'in' ? 'up' : 'in')} className="text-lilac-700 underline-offset-2 hover:underline">
            {mode === 'in' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
      </form>
    </Modal>
  )
}

const ago = (t: number) => {
  const s = Math.round((Date.now() - t) / 1000)
  return s < 10 ? 'just now' : s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`
}

/** Top-right of the sidebar, opposite the logo: sign in, or your avatar with a sync dot and a small menu. */
export function AccountRow() {
  if (accountsConfigured) return <AccountMenu />
  // no accounts here: settings still need a way in
  return (
    <Tip label="My settings"><button onClick={openSettings} aria-label="My settings" className="ml-auto grid h-7 w-7 place-items-center rounded-full text-ink-soft transition hover:bg-white/70">
      <IconGear size={16} />
    </button></Tip>
  )
}

function AccountMenu() {
  const { data } = authClient.useSession()
  const sync = useSync()
  const unread = useUnread()
  const people = useStore((s) => s.people)
  const [menu, setMenu] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  if (!data) {
    return (
      <span className="ml-auto flex items-center gap-1">
        <Tip label="My settings"><button onClick={openSettings} aria-label="My settings" className="grid h-7 w-7 place-items-center rounded-full text-ink-soft transition hover:bg-white/70">
          <IconGear size={16} />
        </button></Tip>
        <button onClick={() => openAuth('in')} className="rounded-full bg-white/60 px-3 py-1 text-xs text-ink-soft transition hover:bg-white" title="Keep your pond on every device">
          Sign in
        </button>
      </span>
    )
  }
  const status =
    sync.status === 'syncing' ? 'Syncing…' : sync.status === 'offline' ? 'Offline: saved on this device' : sync.status === 'error' ? 'Couldn’t sync. Tap Sync now to retry' : sync.tooLarge ? `${sync.tooLarge} item${sync.tooLarge === 1 ? ' is' : 's are'} too big to sync (remove a picture)` : sync.lastAt ? `Synced ${ago(sync.lastAt)}` : 'Signed in'
  const dot = sync.status === 'error' ? 'bg-danger' : sync.status === 'offline' ? 'bg-ink-faint' : sync.status === 'syncing' ? 'animate-pulse bg-lilac-400' : 'bg-[#6fc29a]'
  const me = people.find((p) => p.id === `me-${data.user.id}`)
  const initial = (data.user.name || data.user.email)[0]?.toUpperCase()
  // your profile picture (My Profile) stands in for the initial, here and in the menu
  const picture = me?.photo
  const item = 'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition hover:bg-lilac-100/70'
  return (
    <>
      <button
        ref={ref}
        onClick={() => setMenu((m) => !m)}
        aria-haspopup="menu"
        aria-expanded={menu}
        aria-label={`Account: ${data.user.name || data.user.email}. ${status}${unread ? `. ${unread} to look at` : ''}`}
        className="relative ml-auto grid h-8 w-8 shrink-0 place-items-center rounded-full border border-lilac-500 bg-lilac-200 text-sm font-semibold text-lilac-700 transition hover:scale-105"
      >
        {picture ? <img src={picture} alt="" draggable={false} className="h-full w-full rounded-full object-cover" /> : initial}
        {sync.status === 'error' && <span aria-hidden title="Couldn’t sync" className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-white/80" />}
        {unread > 0 && (
          <span aria-hidden className="absolute -right-2 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-lilac-500 px-1 text-[0.6rem] font-semibold leading-none text-white ring-1 ring-white/80">
            {unread}
          </span>
        )}
      </button>
      <Popover open={menu} onClose={() => setMenu(false)} anchor={ref} align="end" className="w-60 p-1.5">
        <div className="flex items-center gap-2.5 px-2.5 pb-2 pt-1.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border border-lilac-500 bg-lilac-200 text-base font-semibold text-lilac-700">{picture ? <img src={picture} alt="" draggable={false} className="h-full w-full object-cover" /> : initial}</span>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium leading-tight">{data.user.name || data.user.email}</div>
            <div className="truncate text-xs text-ink-faint">{data.user.email}</div>
          </div>
        </div>
        <div className={`mx-2.5 mb-1.5 flex items-center gap-1.5 rounded-lg bg-white/50 px-2 py-1 text-[0.7rem] ${sync.status === 'error' ? 'text-danger-ink' : 'text-ink-soft'}`}>
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
          <span className="min-w-0 flex-1 truncate">{status}</span>
          {sync.peers > 0 && sync.status !== 'error' && <span className="shrink-0 text-lilac-700">live</span>}
          <button
            onClick={() => void syncNow(data.user.id)}
            disabled={sync.status === 'syncing'}
            aria-label="Sync now"
            title="Sync now"
            className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-ink-soft transition hover:bg-white/80 hover:text-lilac-700"
          >
            <span className={`inline-grid ${sync.status === 'syncing' ? 'animate-spin' : ''}`}>
              <IconRepeat size={13} />
            </span>
          </button>
        </div>
        {sync.status === 'error' && sync.error && <div className="mx-2.5 mb-1.5 break-words rounded-lg bg-white/60 px-2 py-1 text-[0.7rem] text-ink-soft">{sync.error}</div>}
        {sync.peers > 0 && sync.status !== 'error' && <div className="mx-2.5 mb-1.5 text-[0.7rem] text-lilac-700">Also open on {sync.peers === 1 ? 'another device' : `${sync.peers} other devices`}</div>}
        <button
          className={item}
          onClick={() => {
            setMenu(false)
            if (me) openPerson({ id: me.id })
          }}
        >
          <IconPerson size={16} /> My Profile
        </button>
        <button
          className={item}
          onClick={() => {
            setMenu(false)
            openNotices()
          }}
        >
          <IconBell size={16} /> Notifications
          {unread > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-lilac-500 px-1.5 text-[0.65rem] font-semibold text-white">{unread}</span>}
        </button>
        <button
          className={item}
          onClick={() => {
            setMenu(false)
            openSettings()
          }}
        >
          <IconGear size={16} /> My settings
        </button>
        <button
          className={item}
          onClick={() => {
            setMenu(false)
            openFeedback()
          }}
        >
          <IconFeedback size={16} /> Bugs and features
        </button>
        <div aria-hidden className="mx-2.5 my-1 h-px bg-ink-faint/20" />
        <button
          className={`${item} text-danger-ink`}
          onClick={async () => {
            setMenu(false)
            if (!(await askConfirm({ title: 'Sign out?', message: 'Your pond stays safe in your account. It is removed from this device until you sign in again.', confirmLabel: 'Sign out', cancelLabel: 'Stay signed in' }))) return
            await authClient.signOut()
            forgetAccountData()
          }}
        >
          <IconSignOut size={16} /> Sign out
        </button>
      </Popover>
    </>
  )
}
