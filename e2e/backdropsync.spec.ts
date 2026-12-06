import { expect, test, type Page } from '@playwright/test'

// One person, two browsers: the background photo chosen on one shows on the other, and removing it follows too.
const stamp = Date.now()
const password = 'hunter2hunter2'
const email = `pia${stamp}@example.com`
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

async function start(page: Page) {
  await page.addInitScript(() => localStorage.setItem('lilac-welcomed', '1'))
  await page.goto('/')
  await page.locator('[data-node]').first().waitFor()
  await page.getByRole('button', { name: 'Dismiss' }).click({ timeout: 2500 }).catch(() => {})
}

test('the background photo follows the person from one device to another', async ({ browser }) => {
  test.setTimeout(120_000)
  const a = await (await browser.newContext()).newPage()
  await start(a)
  await a.getByRole('button', { name: 'Sign in' }).click()
  await a.getByRole('button', { name: 'Create an account' }).click()
  await a.getByPlaceholder('Your name').fill('Pia Pond')
  await a.getByPlaceholder('Email').fill(email)
  await a.getByPlaceholder(/Password/).fill(password)
  if (await a.getByLabel('Confirm password').count()) await a.getByLabel('Confirm password').fill(password)
  await a.getByRole('button', { name: 'Create account' }).click()
  await expect(a.locator('[aria-label^="Account"]')).toBeVisible()

  await a.getByRole('button', { name: 'Background photo' }).click()
  await a.getByLabel('Choose a background photo').setInputFiles({ name: 'sky.png', mimeType: 'image/png', buffer: PNG })
  await expect(a.locator('[data-backdrop="pond"]')).toBeAttached()

  // a second browser signs in to the same account and gets the photo (the choice and the picture both come from the account)
  const b = await (await browser.newContext()).newPage()
  await start(b)
  await b.getByRole('button', { name: 'Sign in' }).click()
  const d = b.getByRole('dialog')
  await b.waitForTimeout(700)
  await expect(async () => {
    await d.getByPlaceholder('Email').fill(email)
    await d.getByPlaceholder('Password').fill(password)
    if (await d.getByLabel('Confirm password').count()) await d.getByLabel('Confirm password').fill(password)
    await expect(d.getByPlaceholder('Password')).toHaveValue(password)
  }).toPass()
  await d.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(b.locator('[aria-label^="Account"]')).toBeVisible()
  await expect(b.locator('[data-backdrop="pond"]')).toBeAttached({ timeout: 30_000 })

  // taking it away there takes it away here
  await b.getByRole('button', { name: 'Background photo' }).click()
  await b.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(b.locator('[data-backdrop]')).toHaveCount(0)
  await expect(a.locator('[data-backdrop]')).toHaveCount(0, { timeout: 30_000 })
})
