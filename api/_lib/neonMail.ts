import { createPublicKey, verify } from 'node:crypto'
import { EMAILS, fill } from './emailText.js'
import { sendMail } from './mail.js'

/**
 * Neon Auth hands the sending of its emails to us (a webhook for the events `send.otp` and, if enabled, `send.magic_link`),
 * so the wording is ours (api/_lib/emailText.ts). Each request is signed by Neon (a detached EdDSA JWS over the timestamp and the
 * raw body); the public key comes from the Auth URL's JWKS. There is no shared secret.
 */
type Jwk = { kid?: string } & Record<string, unknown>
let jwksCache: { at: number; keys: Jwk[] } | null = null

async function keyFor(kid: string): Promise<Jwk | undefined> {
  const base = (process.env.NEON_AUTH_BASE_URL ?? '').replace(/\/+$/, '')
  if (!base) throw new Error('NEON_AUTH_BASE_URL is not set')
  const fresh = jwksCache && Date.now() - jwksCache.at < 3_600_000
  const hit = fresh ? jwksCache!.keys.find((k) => k.kid === kid) : undefined
  if (hit) return hit
  if (jwksCache && Date.now() - jwksCache.at < 60_000) return undefined // an unknown key: look again at most once a minute
  const res = await fetch(`${base}/.well-known/jwks.json`)
  if (!res.ok) throw new Error(`jwks ${res.status}`)
  jwksCache = { at: Date.now(), keys: ((await res.json()) as { keys: Jwk[] }).keys ?? [] }
  return jwksCache.keys.find((k) => k.kid === kid)
}

export const resetJwksCache = () => (jwksCache = null)

/** True only for a request Neon signed, in the last five minutes. */
export async function verifyNeon(raw: string, h: Headers): Promise<boolean> {
  const sig = h.get('neon-better-auth-signature') ?? ''
  const kid = h.get('neon-better-auth-signature-kid') ?? ''
  const ts = h.get('neon-better-auth-timestamp') ?? ''
  const [head, middle, tail] = sig.split('.')
  if (!head || middle !== '' || !tail || !kid || !/^\d+$/.test(ts)) return false
  if (Math.abs(Date.now() - Number(ts)) > 5 * 60_000) return false
  const jwk = await keyFor(kid)
  if (!jwk) return false
  const input = `${head}.${Buffer.from(`${ts}.${Buffer.from(raw, 'utf8').toString('base64url')}`, 'utf8').toString('base64url')}`
  return verify(null, Buffer.from(input), createPublicKey({ key: jwk as never, format: 'jwk' }), Buffer.from(tail, 'base64url'))
}

type Event = { event_type?: string; user?: { email?: string }; event_data?: { otp_code?: string; otp_type?: string; link_type?: string; link_url?: string; expires_at?: string } }

/** Send the email an event asks for. Answers false when it could not be sent (Neon then retries). */
export async function deliver(ev: Event): Promise<boolean> {
  const to = ev.user?.email
  const d = ev.event_data ?? {}
  if (!to) return true // nothing to send to
  const minutes = String(Math.max(1, Math.round((Date.parse(d.expires_at ?? '') - Date.now()) / 60_000) || 10))
  if (ev.event_type === 'send.otp' && d.otp_code) {
    const t = d.otp_type === 'forget-password' ? EMAILS.reset : d.otp_type === 'sign-in' ? EMAILS.signin : EMAILS.verify
    const v = { code: d.otp_code, minutes }
    return sendMail(to, fill(t.subject, v), fill(t.body, v))
  }
  if (ev.event_type === 'send.magic_link' && d.link_url) {
    const t = d.link_type === 'forget-password' ? EMAILS.reset : d.link_type === 'sign-in' ? EMAILS.signin : EMAILS.verify
    const v = { code: d.link_url, minutes }
    return sendMail(to, fill(t.subject.replace(': {code}', '').replace(': code {code}', ''), v), `${fill(t.body.split('\n')[0].replace(/code is \{code\}/, 'link is below'), v)}\n\n${d.link_url}\n\nIt works for ${minutes} minutes. If you did not ask for this, ignore this email.`)
  }
  return true // an event we do not send
}
