import { expect, test } from '@playwright/test'

// Runs against the local backend (a mock of Neon Auth + the real API on an in-memory database): see playwright.config.ts
test.describe('accounts', () => {
  const email = `tester${Date.now()}@example.com`
  const password = 'hunter2hunter2'

  test('sign up, clear everything and delete the account, each behind the email and password again', async ({ page }) => {
    await page.goto('/')
    await page.locator('[data-node]').first().waitFor()
    await page.getByRole('button', { name: 'Dismiss' }).click({ timeout: 2500 }).catch(() => {}) // the demo reminder banner
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.getByRole('button', { name: 'Create an account' }).click()
    await page.getByPlaceholder('Your name').fill('Test Person')
    await page.getByPlaceholder('Email').fill(email)
    await page.getByPlaceholder(/Password/).fill(password)
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.locator('[aria-label^="Account"]')).toBeVisible()

    const state = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('lilac-v1')!).state; return [s.tasks.length, s.folders.length, s.people.length] })
    await expect.poll(async () => (await state())[0]).toBeGreaterThan(20)

    // clear: refused with a wrong password, allowed with the right one
    await page.locator('[aria-label^="Account"]').click()
    await page.getByRole('button', { name: /My settings/ }).click()
    await page.getByRole('button', { name: 'Clear all data' }).click()
    const confirm = page.getByRole('button', { name: 'Clear everything', exact: true })
    await expect(confirm).toBeDisabled()
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill('not-the-password')
    await confirm.click()
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('don’t match')
    expect((await state())[0]).toBeGreaterThan(20)
    await page.getByLabel('Password').fill(password)
    await confirm.click()
    await expect.poll(async () => (await state())[0]).toBe(0)

    // delete the account
    await page.getByRole('button', { name: 'Delete account' }).click()
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Delete my account', exact: true }).click()
    await page.getByRole('button', { name: 'Close settings' }).click()
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
    // and the login no longer works
    await page.getByRole('button', { name: 'Sign in' }).click()
    const dialog = page.getByRole('dialog')
    await page.waitForTimeout(700) // (it clears the password field as it opens: let it, then type)
    await expect(async () => {
      // (the dialog clears its password field as it opens; fill until it sticks)
      await dialog.getByPlaceholder('Email').fill(email)
      await dialog.getByPlaceholder('Password').fill(password)
      await expect(dialog.getByPlaceholder('Password')).toHaveValue(password)
    }).toPass()
    await dialog.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(dialog.getByRole('alert')).toBeVisible()
  })
})

test.describe('confirming an email', () => {
  test('a new account asks for the emailed code, then signs in', async ({ page }) => {
    const email = `new+verify${Date.now()}@example.com`
    await page.goto('/')
    await page.locator('[data-node]').first().waitFor()
    await page.getByRole('button', { name: 'Dismiss' }).click({ timeout: 2500 }).catch(() => {})
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.getByRole('button', { name: 'Create an account' }).click()
    await page.getByPlaceholder('Your name').fill('New Person')
    await page.getByPlaceholder('Email').fill(email)
    await page.getByPlaceholder(/Password/).fill('hunter2hunter2')
    await page.getByRole('button', { name: 'Create account' }).click()
    // no session yet: it asks for the code that was emailed
    await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeVisible()
    await page.getByLabel('Confirmation code').fill('000000')
    await page.getByRole('button', { name: 'Confirm', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('isn’t right')
    await page.getByLabel('Confirmation code').fill('123456')
    await page.getByRole('button', { name: 'Confirm', exact: true }).click()
    // confirmed: the sign-in form opens
    const dialog = page.getByRole('dialog').filter({ hasText: 'Welcome back' })
    await expect(dialog).toBeVisible()
    await dialog.getByPlaceholder('Email').fill(email)
    await dialog.getByPlaceholder('Password').fill('hunter2hunter2')
    await dialog.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.locator('[aria-label^="Account"]')).toBeVisible()
  })

  test('signing in before confirming offers to email a code', async ({ page }) => {
    const email = `later+verify${Date.now()}@example.com`
    await page.goto('/')
    await page.locator('[data-node]').first().waitFor()
    await page.getByRole('button', { name: 'Dismiss' }).click({ timeout: 2500 }).catch(() => {})
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.getByRole('button', { name: 'Create an account' }).click()
    await page.getByPlaceholder('Email').fill(email)
    await page.getByPlaceholder(/Password/).fill('hunter2hunter2')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeHidden()
    await page.getByRole('button', { name: 'Sign in' }).click()
    const dialog = page.getByRole('dialog').filter({ hasText: 'Welcome back' })
    await page.waitForTimeout(700) // (it clears the password field as it opens: let it, then type)
    await expect(async () => {
      await dialog.getByPlaceholder('Email').fill(email)
      await dialog.getByPlaceholder('Password').fill('hunter2hunter2')
      await expect(dialog.getByPlaceholder('Password')).toHaveValue('hunter2hunter2')
    }).toPass()
    await dialog.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(dialog.getByRole('alert')).toContainText('confirm your email')
    await dialog.getByRole('button', { name: 'Email me a confirmation code' }).click()
    await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeVisible()
  })
})

test.describe('reporting a bug or requesting a feature', () => {
  test('a signed-in person finds it at the bottom of the account menu and can send it; it needs a few words', async ({ page }) => {
    await page.goto('/')
    await page.locator('[data-node]').first().waitFor()
    await page.getByRole('button', { name: 'Dismiss' }).click({ timeout: 2500 }).catch(() => {})
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.getByRole('button', { name: 'Create an account' }).click()
    await page.getByPlaceholder('Your name').fill('Report Person')
    await page.getByPlaceholder('Email').fill(`report${Date.now()}@example.com`)
    await page.getByPlaceholder(/Password/).fill('hunter2hunter2')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.locator('[aria-label^="Account"]')).toBeVisible()
    await page.locator('[aria-label^="Account"]').click()
    await page.getByRole('button', { name: /Report a bug or request a feature/ }).click()
    const send = page.getByRole('button', { name: 'Send', exact: true })
    await expect(send).toBeDisabled()
    await page.getByRole('radio', { name: 'Request a feature' }).click()
    await page.getByLabel('What would you like').fill('A dark mode for the pond please')
    await expect(page.getByLabel('Include technical details')).toBeChecked()
    await send.click()
    await expect(page.getByText(/Your idea is on its way/)).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})

test.describe('changing the password', () => {
  test('needs the current password and a matching new one, and the new one works from then on', async ({ page }) => {
    const email = `pw${Date.now()}@example.com`
    await page.goto('/')
    await page.locator('[data-node]').first().waitFor()
    await page.getByRole('button', { name: 'Dismiss' }).click({ timeout: 2500 }).catch(() => {})
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.getByRole('button', { name: 'Create an account' }).click()
    await page.getByPlaceholder('Your name').fill('Pass Word')
    await page.getByPlaceholder('Email').fill(email)
    await page.getByPlaceholder(/Password/).fill('old-password-1')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.locator('[aria-label^="Account"]')).toBeVisible()
    await page.locator('[aria-label^="Account"]').click()
    await page.getByRole('button', { name: /My settings/ }).click()
    await page.getByRole('button', { name: 'Change password' }).click()
    const dialog = page.getByRole('dialog', { name: 'Change password' })
    const save = dialog.getByRole('button', { name: 'Change password' })
    await expect(save).toBeDisabled()
    // a wrong current password is refused, with a plain message
    await dialog.getByLabel('Current password').fill('not-it-at-all')
    await dialog.getByLabel('New password', { exact: true }).fill('new-password-2')
    await dialog.getByLabel('Confirm new password').fill('different-1')
    await expect(dialog.getByText('The two don’t match.')).toBeVisible()
    await expect(save).toBeDisabled()
    await dialog.getByLabel('Confirm new password').fill('new-password-2')
    await save.click()
    await expect(dialog.getByRole('alert')).toContainText('isn’t your current password')
    // the right one changes it
    await dialog.getByLabel('Current password').fill('old-password-1')
    await save.click()
    await expect(page.getByText('Your password is changed.')).toBeVisible()
    // sign out, and only the new password gets back in
    await page.getByRole('button', { name: 'Close settings' }).click()
    await page.locator('[aria-label^="Account"]').click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await page.getByRole('dialog', { name: 'Sign out?' }).getByRole('button', { name: 'Sign out' }).click()
    const signIn = async (pw: string) => {
      const d = page.getByRole('dialog')
      await page.waitForTimeout(700) // (the dialog clears its password field as it opens: let it, then type)
      await expect(async () => {
        await d.getByPlaceholder('Email').fill(email)
        await d.getByPlaceholder('Password').fill(pw)
        await expect(d.getByPlaceholder('Password')).toHaveValue(pw)
      }).toPass()
      await d.getByRole('button', { name: 'Sign in', exact: true }).click()
    }
    await page.getByRole('button', { name: 'Sign in' }).click()
    await signIn('old-password-1')
    await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
    await signIn('new-password-2')
    await expect(page.locator('[aria-label^="Account"]')).toBeVisible()
  })
})
