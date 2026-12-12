import { deliver, verifyNeon } from './_lib/neonMail.js'

/** POST /api/neonmail: Neon Auth's email webhook (sign-up codes, password resets). Signed by Neon; see docs/ACCOUNTS.md. */
export async function POST(request: Request) {
  try {
    const raw = await request.text()
    if (!(await verifyNeon(raw, request.headers))) return new Response('not signed by Neon', { status: 401 })
    const ok = await deliver(JSON.parse(raw))
    return new Response(ok ? 'ok' : 'email not sent', { status: ok ? 200 : 502 }) // 5xx: Neon tries again
  } catch (e) {
    console.error('neonmail failed', e)
    return new Response('failed', { status: 500 })
  }
}
