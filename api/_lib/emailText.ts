/**
 * The words of the emails Lilac sends itself (invitations). Edit the text here; nothing else needs to change.
 * `{name}` is the sender's name, `{group}` the shared group's name, `{link}` the address to open, `{role}` what they can do.
 * (Sign-up codes and password resets are sent by Neon Auth, not from here.)
 */
export const EMAILS = {
  /** Sign-up and sign-in codes and password resets: Neon Auth asks us to send these (see api/neonmail.ts). {code} is the 6-digit code, {minutes} how long it lasts. */
  verify: {
    subject: 'Your Lilac confirmation code: {code}',
    body: ['Your Lilac confirmation code is {code}.', '', 'Type it into the box in Lilac. It works for {minutes} minutes.', '', 'If you did not ask for this, you can ignore this email.'].join('\n'),
  },
  reset: {
    subject: 'Reset your Lilac password: code {code}',
    body: ['Your code for choosing a new Lilac password is {code}.', '', 'Type it into Lilac along with your new password. It works for {minutes} minutes.', '', 'If you did not ask for this, ignore this email; your password has not changed.'].join('\n'),
  },
  signin: {
    subject: 'Your Lilac sign-in code: {code}',
    body: ['Your Lilac sign-in code is {code}.', '', 'It works for {minutes} minutes.', '', 'If you did not ask for this, you can ignore this email.'].join('\n'),
  },
  /** Someone added this address to their contacts and asked to connect. */
  connect: {
    subject: '{name} invited you to Lilac',
    body: [
      '{name} would like to connect with you on Lilac.',
      '',
      'Lilac is a calm place to keep your tasks, plans and people. Once you have an account and use this email address,',
      'you will see their request and can choose what to share back.',
      '',
      'Make a free account: {link}',
      '',
      'If you were not expecting this, you can ignore this email. Nothing happens unless you sign up.',
    ].join('\n'),
  },
  /** Someone shared a group or task with this address. */
  share: {
    subject: '{name} shared “{group}” with you on Lilac',
    body: [
      '{name} invited you to “{group}” on Lilac. You can {role}.',
      '',
      'Open it here (the link works once and lasts 14 days): {link}',
      '',
      'You will be asked to sign in or make a free account first.',
      '',
      'If you were not expecting this, you can ignore this email.',
    ].join('\n'),
  },
} as const

export const fill = (text: string, vars: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '')
