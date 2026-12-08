import { getPool } from './_lib/db.js'
import { BadRequest, markOpen, removeSubscription, saveSubscription } from './_lib/push.js'
import { alertOwner, pausedText, sweepHealth } from './_lib/health.js'
import { getVerifier } from './_lib/verify.js'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

/** POST /api/push: { action: 'config' } gives the public key; 'subscribe' / 'unsubscribe' manage this device's push address. */
export async function POST(request: Request) {
  try {
    const who = await getVerifier().check(request)
    if (!('userId' in who)) return json({ error: 'The server did not accept your sign-in token', reason: who.reason }, 401)
    const body = (await request.json()) as Record<string, unknown>
    if (body.action === 'config') return json({ publicKey: process.env.VAPID_PUBLIC_KEY ?? null })
    // are reminders going out from the server right now? (the app tells people when they are not; the first to ask also tells the owner)
    if (body.action === 'status') {
      const h = await sweepHealth(getPool())
      if (h.paused) await alertOwner(getPool(), pausedText(h)).catch(() => undefined)
      return json({ paused: h.paused, since: h.lastOkAt })
    }
    if (body.action === 'subscribe') await saveSubscription(getPool(), who.userId, body)
    else if (body.action === 'open' || body.action === 'closed') await markOpen(getPool(), who.userId, body.endpoint, body.action === 'open')
    else if (body.action === 'unsubscribe') await removeSubscription(getPool(), who.userId, body.endpoint)
    else throw new BadRequest('Unknown action')
    return json({ ok: true })
  } catch (e) {
    if (e instanceof BadRequest || e instanceof SyntaxError) return json({ error: (e as Error).message }, 400)
    console.error('push failed', e)
    const code = (e as { code?: string })?.code
    return json({ error: code === '42P01' ? 'The database tables are missing. Run db/schema.sql in the Neon SQL editor.' : 'Push failed on the server. See the function log.' }, code === '42P01' ? 503 : 500)
  }
}
