import { useEffect, useState } from 'react'
import { authClient } from '../sync/auth'
import { refreshPushHealth, usePushHealth } from '../sync/push'
import { useStore } from '../state/store'
import { useExit } from './anim'
import { IconBell } from './icons'

const EVERY_MS = 10 * 60_000

/**
 * Reminders that reach you while Lilac is closed come from the server. When it has stopped sending them, someone who relies on that should know:
 * a small notice says so (reminders still show while the app is open). Checked now and then while the app is in view, only for people signed in who have the alerts on.
 */
export function PushStatus() {
  const signedIn = !!authClient.useSession().data
  const wanted = useStore((s) => s.settings.systemNotifications)
  const paused = usePushHealth((s) => s.paused)
  const [dismissed, setDismissed] = useState(false)
  const active = signedIn && wanted && typeof Notification !== 'undefined' && Notification.permission === 'granted'
  useEffect(() => {
    if (!active) return
    void refreshPushHealth()
    const iv = window.setInterval(() => document.visibilityState === 'visible' && void refreshPushHealth(), EVERY_MS)
    const vis = () => document.visibilityState === 'visible' && void refreshPushHealth()
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.clearInterval(iv)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [active])
  // (a new stoppage is shown again even if the last one was dismissed)
  useEffect(() => {
    if (!paused) setDismissed(false)
  }, [paused])
  const open = active && paused && !dismissed
  const { mounted, closing } = useExit(open, 220)
  if (!mounted) return null
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-[var(--z-notice)] flex justify-center" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))', paddingLeft: 'max(1rem, var(--safe-l))', paddingRight: 'max(1rem, var(--safe-r))' }}>
      <div className={`pointer-events-auto flex max-w-md items-start gap-2 ${closing ? 'pop-out' : 'pop-in'}`}>
        <div className="glass glass-strong flex items-start gap-2.5 rounded-2xl py-2.5 pl-3.5 pr-4 text-sm shadow-xl shadow-lilac-500/25">
          <span className="mt-0.5 text-lilac-600">
            <IconBell size={18} />
          </span>
          <span>
            <b className="font-medium text-lilac-700">Alerts are paused for now.</b> Reminders only show while Lilac is open until the server catches up.
          </span>
        </div>
        <button onClick={() => setDismissed(true)} className="glass-soft grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-faint hover:text-ink" aria-label="Dismiss">
          ×
        </button>
      </div>
    </div>
  )
}
