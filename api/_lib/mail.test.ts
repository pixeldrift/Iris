import { afterEach, describe, expect, it, vi } from 'vitest'
import { fill } from './emailText'
import { mailConnectInvite, mailShareInvite } from './mail'

afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.RESEND_API_KEY
  delete process.env.MAIL_FROM
})

describe('invitation emails', () => {
  it('fills the placeholders', () => expect(fill('{a} and {b}{c}', { a: 'x', b: 'y' })).toBe('x and y'))
  it('sends nothing when mail is not configured', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect(await mailConnectInvite('a@b.co', 'Ann')).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })
  it('sends through Resend with the sender, subject and link', async () => {
    process.env.RESEND_API_KEY = 'k'
    process.env.MAIL_FROM = 'Lilac <hi@example.com>'
    const f = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', f)
    expect(await mailShareInvite('a@b.co', 'Ann', 'Trip', 'viewer', 'https://x.test/?join=t')).toBe(true)
    const [url, init] = f.mock.calls[0] as unknown as [string, { body: string }]
    expect(url).toBe('https://api.resend.com/emails')
    const sent = JSON.parse(init.body)
    expect(sent.to).toEqual(['a@b.co'])
    expect(sent.subject).toContain('Ann shared “Trip”')
    expect(sent.text).toContain('https://x.test/?join=t&email=a%40b.co')
    expect(sent.text).toContain('(a@b.co)')
  })
})
