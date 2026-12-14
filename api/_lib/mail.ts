import { EMAILS, fill } from './emailText.js'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Where links in emails point: APP_URL on the server. (Never taken from a request, so an email cannot be made to link elsewhere.) */
export const appUrl = () => (process.env.APP_URL ?? '').replace(/\/+$/, '')

/** Send one email through Resend. Answers false (and sends nothing) when RESEND_API_KEY or MAIL_FROM is not set, or the send fails. */
export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  const from = process.env.MAIL_FROM
  if (!key || !from) return false
  try {
    const html = `<div style="font-family:system-ui,sans-serif;line-height:1.5;color:#2b2540">${esc(text).replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</div>`
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
    })
    if (!res.ok) console.error('email not sent', res.status)
    return res.ok
  } catch (e) {
    console.error('email failed', e)
    return false
  }
}

export const mailConnectInvite = (to: string, name: string) => {
  const v = { name, email: to, link: `${appUrl() || 'https://lilac.app'}/?email=${encodeURIComponent(to)}` }
  return sendMail(to, fill(EMAILS.connect.subject, v), fill(EMAILS.connect.body, v))
}

export const mailShareInvite = (to: string, name: string, group: string, role: 'editor' | 'viewer', link: string) => {
  const v = { name, group, email: to, link: `${link}${link.includes('?') ? '&' : '?'}email=${encodeURIComponent(to)}`, role: role === 'viewer' ? 'view it' : 'view and edit it' }
  return sendMail(to, fill(EMAILS.share.subject, v), fill(EMAILS.share.body, v))
}
