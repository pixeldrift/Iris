import { generateKeyPairSync, sign } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deliver, resetJwksCache, verifyNeon } from './neonMail'

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' }
const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64url')

function signed(raw: string, ts = String(Date.now())) {
  const head = b64('{"alg":"EdDSA","kid":"k1"}')
  const input = `${head}.${b64(`${ts}.${b64(raw)}`)}`
  const sig = sign(null, Buffer.from(input), privateKey).toString('base64url')
  return new Headers({ 'neon-better-auth-signature': `${head}..${sig}`, 'neon-better-auth-signature-kid': 'k1', 'neon-better-auth-timestamp': ts })
}

beforeEach(() => {
  resetJwksCache()
  process.env.NEON_AUTH_BASE_URL = 'https://auth.example.test'
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ keys: [jwk] }))))
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.RESEND_API_KEY
  delete process.env.MAIL_FROM
})

describe('Neon email webhook', () => {
  const raw = '{"event_type":"send.otp"}'
  it('accepts a request Neon signed', async () => expect(await verifyNeon(raw, signed(raw))).toBe(true))
  it('refuses a changed body, an old timestamp and a missing signature', async () => {
    expect(await verifyNeon(raw + ' ', signed(raw))).toBe(false)
    expect(await verifyNeon(raw, signed(raw, String(Date.now() - 10 * 60_000)))).toBe(false)
    expect(await verifyNeon(raw, new Headers())).toBe(false)
  })
  it('emails the code in our own words, and reports a failed send', async () => {
    process.env.RESEND_API_KEY = 'k'
    process.env.MAIL_FROM = 'Lilac <a@b.co>'
    const f = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', f)
    const ev = { event_type: 'send.otp', user: { email: 'x@y.co' }, event_data: { otp_code: '123456', otp_type: 'forget-password', expires_at: new Date(Date.now() + 600_000).toISOString() } }
    expect(await deliver(ev)).toBe(true)
    const body = JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body)
    expect(body.to).toEqual(['x@y.co'])
    expect(body.text).toContain('123456')
    expect(body.subject).toContain('password code')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 500 })))
    expect(await deliver(ev)).toBe(false)
  })
})
