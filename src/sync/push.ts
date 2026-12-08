import { create } from 'zustand'
import { accountsConfigured, apiToken } from './auth'

/**
 * Web Push: gives the server this device's push address so reminders arrive when Lilac is closed.
 * Everything here fails quietly (not signed in, server not set up, browser without push): reminders still work in the app.
 */
async function call(body: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const token = await apiToken()
  if (!token) return null
  const res = await fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
  return res.ok ? ((await res.json()) as Record<string, unknown>) : null
}

const keyBytes = (b64: string) => {
  const raw = atob(b64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64.length / 4) * 4, '='))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export const pushSupported = () => accountsConfigured && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof PushManager !== 'undefined'

/** Subscribe this device (safe to repeat: it refreshes the saved address). Returns whether the server has it. */
export async function enablePush(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted') return false
  try {
    const cfg = await call({ action: 'config' })
    const publicKey = cfg?.publicKey
    if (typeof publicKey !== 'string') return false
    const reg = await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) as BufferSource }))
    const ok = await call({ action: 'subscribe', subscription: sub.toJSON(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
    return !!ok
  } catch {
    return false
  }
}

/**
 * While the app is open here it rings for itself, so it tells the server (every minute, and when it closes) not to push to this
 * device. Other devices are unaffected. Returns a function that stops.
 */
export function keepOpenMarked(): () => void {
  if (!pushSupported() || Notification.permission !== 'granted') return () => {}
  let stopped = false
  const tell = async (action: 'open' | 'closed') => {
    try {
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
      if (sub) await call({ action, endpoint: sub.endpoint })
    } catch {
      /* the server will stop waiting for us by itself */
    }
  }
  void tell('open')
  const timer = window.setInterval(() => !stopped && void tell('open'), 60_000)
  const bye = () => void tell('closed')
  window.addEventListener('pagehide', bye)
  return () => {
    stopped = true
    window.clearInterval(timer)
    window.removeEventListener('pagehide', bye)
  }
}

/** Stop pushes to this device. */
export async function disablePush(): Promise<void> {
  if (!pushSupported()) return
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (!sub) return
    await call({ action: 'unsubscribe', endpoint: sub.endpoint })
    await sub.unsubscribe()
  } catch {
    /* nothing to undo */
  }
}

/** Whether the server is sending reminders right now (it can stop: a failing job, a database out of allowance). Unknown counts as fine: never alarm without cause. */
export const usePushHealth = create<{ paused: boolean }>(() => ({ paused: false }))

/** Ask the server whether reminders are going out; quietly leaves things as they were if it cannot be asked. */
export async function refreshPushHealth(): Promise<void> {
  try {
    const r = await call({ action: 'status' })
    if (r && typeof r.paused === 'boolean') usePushHealth.setState({ paused: r.paused })
  } catch {
    /* offline or the server is down: say nothing new */
  }
}
