import type { Db } from './db.js'

/**
 * Knowing when background work has stopped. The reminder sweep is run by something outside the app (a pinger), so if that stops, or the sweep
 * starts failing, nothing inside the app would notice. This keeps a heartbeat in the database, lets the app say "reminders are paused" to people,
 * pings an outside watcher (healthchecks.io style: it alerts when the pings stop, even if the whole server is down), and tells the owner.
 */
export const SWEEP = 'push-sweep'
/** No good sweep for this long means reminders are not going out (the sweep is meant to run every minute). */
export const STALE_MS = 6 * 60_000
/** The owner is told about a stoppage at most this often. */
export const ALERT_EVERY_MS = 6 * 3_600_000

type Fetch = (url: string, init: RequestInit) => Promise<Response>
interface Env {
  HEALTHCHECK_URL?: string
  ALERT_WEBHOOK_URL?: string
  FEEDBACK_WEBHOOK_URL?: string
}

/** A sweep worked: remember when (and that it is not failing any more). */
export async function recordOk(db: Db): Promise<void> {
  await db.query(
    `insert into job_status (name, last_ok_at, runs) values ($1, now(), 1)
     on conflict (name) do update set last_ok_at = now(), consecutive_failures = 0, runs = job_status.runs + 1`,
    [SWEEP],
  )
}

/** A sweep failed: remember what and how many times in a row. (Never includes anything secret: only the message.) */
export async function recordFailure(db: Db, message: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `insert into job_status (name, last_error_at, last_error, consecutive_failures, runs) values ($1, now(), $2, 1, 1)
     on conflict (name) do update set last_error_at = now(), last_error = $2, consecutive_failures = job_status.consecutive_failures + 1, runs = job_status.runs + 1
     returning consecutive_failures as n`,
    [SWEEP, message.slice(0, 300)],
  )
  return rows[0]?.n ?? 1
}

export interface SweepHealth {
  /** Reminders are not being sent from the server right now. */
  paused: boolean
  lastOkAt: number | null
  lastError: string | null
}

/** Is the sweep working? (One read of one small row.) */
export async function sweepHealth(db: Db, now = Date.now()): Promise<SweepHealth> {
  const { rows } = await db.query<{ ok: string | null; err: string | null; fails: number }>(
    `select (extract(epoch from last_ok_at) * 1000)::bigint::text as ok, last_error as err, consecutive_failures as fails from job_status where name = $1`,
    [SWEEP],
  )
  const r = rows[0]
  const lastOkAt = r?.ok ? Number(r.ok) : null
  return { paused: lastOkAt === null || now - lastOkAt > STALE_MS, lastOkAt, lastError: r?.err ?? null }
}

/** Tell the owner, once in a while: only the first caller in each window gets to (the claim is a single conditional update). */
export async function alertOwner(db: Db, text: string, env: Env = process.env, fetcher: Fetch = fetch): Promise<boolean> {
  const url = env.ALERT_WEBHOOK_URL || env.FEEDBACK_WEBHOOK_URL
  if (!url) return false
  const claim = await db.query(
    `update job_status set alerted_at = now() where name = $1 and (alerted_at is null or alerted_at < now() - ($2 || ' milliseconds')::interval) returning name`,
    [SWEEP, String(ALERT_EVERY_MS)],
  )
  if (!claim.rows.length) return false
  try {
    await fetcher(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: text, text }), signal: AbortSignal.timeout(4000) })
    return true
  } catch (e) {
    console.error('alert failed', e)
    return false
  }
}

/** Ping the outside watcher: it raises the alarm when pings stop arriving, which is the one thing that still works when this server cannot. */
export async function pingWatcher(ok: boolean, message = '', env: Env = process.env, fetcher: Fetch = fetch): Promise<void> {
  const base = env.HEALTHCHECK_URL
  if (!base || !/^https:\/\//.test(base)) return
  try {
    await fetcher(ok ? base : `${base.replace(/\/$/, '')}/fail`, { method: 'POST', body: message.slice(0, 500), signal: AbortSignal.timeout(4000) })
  } catch (e) {
    console.error('watcher ping failed', e)
  }
}

/** The sentence for the owner when reminders have stopped. */
export const pausedText = (h: SweepHealth, now = Date.now()) =>
  `⏸ Lilac reminders are paused: ${h.lastOkAt ? `no good sweep for ${Math.round((now - h.lastOkAt) / 60000)} min` : 'the sweep has never run'}.${h.lastError ? ` Last error: ${h.lastError}` : ''} Check the pinger, the Vercel log for /api/remind, and the Neon usage page.`
