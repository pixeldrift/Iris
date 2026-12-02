import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { alertOwner, pausedText, pingWatcher, recordFailure, recordOk, STALE_MS, sweepHealth } from './health'

const SCHEMA = readFileSync(new URL('../../db/schema.sql', import.meta.url), 'utf8')
let db: PGlite
beforeAll(async () => {
  db = new PGlite()
  await db.exec(SCHEMA)
})

describe('knowing when reminders stop', () => {
  it('is paused before any sweep has ever worked, and not after one', async () => {
    expect((await sweepHealth(db)).paused).toBe(true)
    await recordOk(db)
    const h = await sweepHealth(db)
    expect(h.paused).toBe(false)
    expect(h.lastOkAt).toBeGreaterThan(Date.now() - 5000)
  })
  it('is paused again when no sweep has worked for a while', async () => {
    await recordOk(db)
    const later = Date.now() + STALE_MS + 60_000
    expect((await sweepHealth(db, later)).paused).toBe(true)
    expect((await sweepHealth(db, Date.now() + 60_000)).paused).toBe(false)
  })
  it('counts failures in a row, and a good sweep clears the count', async () => {
    expect(await recordFailure(db, 'compute quota')).toBeGreaterThanOrEqual(1)
    const n = await recordFailure(db, 'compute quota')
    expect(n).toBeGreaterThanOrEqual(2)
    expect((await sweepHealth(db)).lastError).toBe('compute quota')
    await recordOk(db)
    expect(await recordFailure(db, 'again')).toBe(1)
  })
  it('tells the owner once per window, and only when a webhook is set', async () => {
    await recordOk(db)
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }))
    expect(await alertOwner(db, 'x', {}, fetcher)).toBe(false)
    await db.query("update job_status set alerted_at = null")
    expect(await alertOwner(db, 'paused', { ALERT_WEBHOOK_URL: 'https://hooks.example/a' }, fetcher)).toBe(true)
    expect(await alertOwner(db, 'paused again', { ALERT_WEBHOOK_URL: 'https://hooks.example/a' }, fetcher)).toBe(false) // (already told)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(JSON.parse((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).text).toBe('paused')
    // the chat webhook used for bug reports is the fallback
    await db.query("update job_status set alerted_at = now() - interval '7 hours'")
    expect(await alertOwner(db, 'later', { FEEDBACK_WEBHOOK_URL: 'https://hooks.example/b' }, fetcher)).toBe(true)
  })
  it('pings the outside watcher on success and on failure, and ignores a non-https address', async () => {
    const fetcher = vi.fn(async () => new Response('ok'))
    await pingWatcher(true, '', { HEALTHCHECK_URL: 'https://hc-ping.com/abc' }, fetcher)
    await pingWatcher(false, 'db down', { HEALTHCHECK_URL: 'https://hc-ping.com/abc/' }, fetcher)
    await pingWatcher(true, '', { HEALTHCHECK_URL: 'http://insecure.example/x' }, fetcher)
    await pingWatcher(true, '', {}, fetcher)
    expect(fetcher.mock.calls.map((c) => (c as unknown as [string])[0])).toEqual(['https://hc-ping.com/abc', 'https://hc-ping.com/abc/fail'])
  })
  it('says what happened in the owner message', () => {
    expect(pausedText({ paused: true, lastOkAt: Date.now() - 12 * 60_000, lastError: 'quota' })).toMatch(/no good sweep for 12 min.*quota/)
    expect(pausedText({ paused: true, lastOkAt: null, lastError: null })).toMatch(/never run/)
  })
})
