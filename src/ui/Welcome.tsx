import { useEffect, useState } from 'react'
import { useGuide } from '../state/guide'
import { remember, welcomed } from '../sync/welcome'
import { Flower } from './Flower'
import { Modal } from './dialogs'

/**
 * The first thing someone signed out sees: what they are looking at is sample data, and how to get their own space. Shown until they choose "Explore the demo"
 * (the sign-in button is always in the sidebar after that). Anything they add while exploring joins their account if they sign up.
 */
export function Welcome({ signedOut, onSignIn, onCreate }: { signedOut: boolean; onSignIn: () => void; onCreate: () => void }) {
  const [gone, setGone] = useState(welcomed)
  const open = signedOut && !gone
  // (the tour waits until this is out of the way)
  useEffect(() => {
    useGuide.getState().setWelcomeOpen(open)
    return () => useGuide.getState().setWelcomeOpen(false)
  }, [open])
  const leave = (then?: () => void) => {
    remember()
    setGone(true)
    then?.()
  }
  return (
    <Modal open={open} onClose={() => leave()} label="Welcome to Lilac">
      <div className="space-y-4 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-lilac-100">
          <Flower hue={285} size={44} />
        </span>
        <div>
          <h2 className="font-display text-2xl italic">Welcome to Lilac</h2>
          <p className="mt-2 text-sm text-ink-soft">
            What you see now is <b className="font-medium text-ink">just an example</b>, so you can look around. Make an account to keep your own tasks, and have them follow you from your phone to your computer.
          </p>
          <p className="mt-2 text-xs text-ink-faint">Anything you add while exploring is kept, and joins your account if you sign up.</p>
        </div>
        <div className="space-y-2">
          <button type="button" onClick={() => leave(onCreate)} className="w-full rounded-full bg-lilac-500 px-5 py-2.5 text-sm font-medium text-white shadow-md shadow-lilac-500/30 transition hover:bg-lilac-600">
            Create an account
          </button>
          <button type="button" onClick={() => leave(onSignIn)} className="w-full rounded-full border border-lilac-300 bg-white/60 px-5 py-2.5 text-sm font-medium text-lilac-700 transition hover:bg-white">
            Sign in
          </button>
          <button type="button" onClick={() => leave()} className="w-full rounded-full px-5 py-2 text-sm text-ink-soft transition hover:bg-white/70">
            Explore the demo
          </button>
        </div>
      </div>
    </Modal>
  )
}
