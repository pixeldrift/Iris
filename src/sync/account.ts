import { forgetAccountData } from './engine'
import { apiToken, authClient } from './auth'

/** Prove it is really them: sign in again with the email and password they just typed. Throws with a plain message. */
export async function reauthenticate(email: string, password: string): Promise<void> {
  let res: { error?: { message?: string } | null } | undefined
  try {
    res = (await authClient.signIn.email({ email, password })) as typeof res
  } catch (e) {
    // the client throws on a refused sign-in too, so only a failed network call is a connection problem
    if (/failed to fetch|network|load failed|offline/i.test(String((e as Error)?.message ?? '')) || navigator.onLine === false) throw new Error('Couldn’t reach Lilac. Check your connection and try again.')
    throw new Error('That email and password don’t match this account.')
  }
  if (res?.error) throw new Error('That email and password don’t match this account.')
}

/** Delete the signed-in account: its data and login on the server, then this device goes back to the signed-out start. */
export async function deleteMyAccount(): Promise<void> {
  const token = await apiToken(true)
  if (!token) throw new Error('You’re not signed in.')
  let res: Response
  try {
    res = await fetch('/api/account', { method: 'POST', headers: { authorization: `Bearer ${token}` } })
  } catch {
    throw new Error('Couldn’t reach Lilac. Nothing was deleted.')
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error ?? 'The server could not delete the account. Nothing was changed.')
  }
  await authClient.signOut().catch(() => undefined)
  forgetAccountData()
}

export { MIN_PASSWORD } from '../core/password'
import { MIN_PASSWORD } from '../core/password'

/** A refusal from the auth service (returned or thrown) as a sentence for the person, or null when it is not one we know. */
function passwordProblem(err: { message?: string; code?: string } | null | undefined): string | null {
  if (!err) return null
  const code = String(err.code ?? '')
  const msg = String(err.message ?? '')
  if (/INVALID_PASSWORD|invalid_credentials/i.test(code) || /invalid (email or )?password|incorrect password|wrong password/i.test(msg)) return 'That isn’t your current password.'
  if (/TOO_SHORT|weak_password/i.test(code) || /too short|weak/i.test(msg)) return `Use at least ${MIN_PASSWORD} characters.`
  if (/TOO_LONG/i.test(code) || /too long/i.test(msg)) return 'That password is too long.'
  return null
}

/** Change the signed-in person's password. Needs the current one. Throws with a plain message. */
export async function changeMyPassword(current: string, next: string, signOutOthers: boolean): Promise<void> {
  let res: { error?: { message?: string; code?: string } | null } | undefined
  try {
    res = (await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: signOutOthers })) as typeof res
  } catch (e) {
    // (the client throws on a refused request too, so only a failed network call is a connection problem)
    if (/failed to fetch|network|load failed|offline/i.test(String((e as Error)?.message ?? '')) || navigator.onLine === false) throw new Error('Couldn’t reach Lilac. Check your connection and try again.')
    throw new Error(passwordProblem(e as { message?: string; code?: string }) ?? 'The password could not be changed. Try again.')
  }
  if (res?.error) throw new Error(passwordProblem(res.error) ?? 'The password could not be changed. Try again.')
}

/** After a password change, this device signs out too: the new password is proved by signing in with it. */
export async function signOutHere(): Promise<void> {
  await authClient.signOut().catch(() => undefined)
  forgetAccountData()
}
