/**
 * The words of the emails Lilac sends itself (invitations). Edit the text here; nothing else needs to change.
 * `{name}` is the sender's name, `{group}` the shared group's name, `{link}` the address to open, `{role}` what they can do.
 * (Sign-up codes and password resets are sent by Neon Auth, not from here.)
 */
export const EMAILS = {
  /** Sign-up and sign-in codes and password resets: Neon Auth asks us to send these (see api/neonmail.ts). {code} is the 6-digit code, {minutes} how long it lasts. */
  verify: {
    subject: '{code} is your Lilac code',
    body: ['Welcome to Lilac! Your confirmation code is {code}.', '', 'Type it into the box in Lilac. It works for {minutes} minutes.', '', 'If this was not you, you can ignore this email.'].join('\n'),
  },
  reset: {
    subject: '{code} is your Lilac password code',
    body: ['Use this code to choose a new Lilac password: {code}.', '', 'Enter it in Lilac with your new password. It works for {minutes} minutes.', '', 'Did not ask for this? Ignore it; your password has not changed.'].join('\n'),
  },
  signin: {
    subject: '{code} is your Lilac sign-in code',
    body: ['Your Lilac sign-in code is {code}.', '', 'It works for {minutes} minutes.', '', 'If you did not ask for this, you can ignore this email.'].join('\n'),
  },
  /** Someone added this address to their contacts and asked to connect. {email} is the address, {link} opens sign-up with it filled in. */
  connect: {
    subject: '{name} invited you to Lilac',
    body: [
      '{name} is using the Lilac app and invited you to join in with them. You can create a free account using this email address ({email}) to check it out.',
      '',
      'Create your account: {link}',
      '',
      'Lilac is a calm place for your tasks, plans and people. Once you are in, you will see {name}’s request and can choose what to share back.',
      '',
      'Already have a Lilac account? Sign in and open your notifications to see the request.',
    ].join('\n'),
  },
  /** Someone shared a group with this address. {link} adds them to the group (it asks them to sign in or sign up first, with the email filled in). */
  share: {
    subject: '{name} shared “{group}” with you on Lilac',
    body: [
      '{name} is using the Lilac app and invited you to “{group}”. You will be able to {role}.',
      '',
      'Click here to see the shared tasks: {link}',
      '',
      'New to Lilac? The link will ask you to create a free account using this email address ({email}). Already have an account? Sign in, or go to your Lilac account and view the notification there.',
      '',
      'The link works once and lasts 14 days.',
    ].join('\n'),
  },
} as const

export const fill = (text: string, vars: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '')
