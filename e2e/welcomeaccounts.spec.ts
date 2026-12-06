import { expect, test } from '@playwright/test'

// The welcome screen for someone who is not signed in: runs against the local backend with accounts switched on (see playwright.config.ts)
const open = async (page: import('@playwright/test').Page) => {
  await page.goto('/')
  await page.locator('[data-node]').first().waitFor()
}

test.describe('the welcome screen', () => {
  test('explains the sample data and offers create account, sign in, or exploring; exploring is remembered', async ({ page }) => {
    await open(page)
    const welcome = page.getByRole('dialog', { name: 'Welcome to Lilac' })
    await expect(welcome).toBeVisible()
    await expect(welcome).toContainText('just an example')
    await expect(welcome.getByRole('button', { name: 'Create an account' })).toBeVisible()
    await expect(welcome.getByRole('button', { name: 'Sign in' })).toBeVisible()
    await welcome.getByRole('button', { name: 'Explore the demo' }).click()
    await expect(welcome).toBeHidden()
    await expect(page.locator('[data-node]').first()).toBeVisible() // (the sample data is right there)
    await page.reload()
    await page.locator('[data-node]').first().waitFor()
    await page.waitForTimeout(800)
    await expect(page.getByRole('dialog', { name: 'Welcome to Lilac' })).toHaveCount(0)
  })

  test('its buttons go straight to creating an account or signing in', async ({ page }) => {
    await open(page)
    await page.getByRole('dialog', { name: 'Welcome to Lilac' }).getByRole('button', { name: 'Create an account' }).click()
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
    await page.reload()
    await page.locator('[data-node]').first().waitFor()
    // (choosing a button counts as having seen it)
    await page.waitForTimeout(800)
    await expect(page.getByRole('dialog', { name: 'Welcome to Lilac' })).toHaveCount(0)
    await page.evaluate(() => localStorage.removeItem('lilac-welcomed'))
    await page.reload()
    await page.getByRole('dialog', { name: 'Welcome to Lilac' }).getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  })

  test('someone who is signed in is not shown it', async ({ page }) => {
    await open(page)
    await page.getByRole('dialog', { name: 'Welcome to Lilac' }).getByRole('button', { name: 'Create an account' }).click()
    await page.waitForTimeout(700)
    await page.getByPlaceholder('Your name').fill('Welcomed')
    await page.getByPlaceholder('Email').fill(`welcome${Date.now()}@example.com`)
    await page.getByPlaceholder(/Password/).fill('hunter2hunter2')
    if (await page.getByLabel('Confirm password').count()) await page.getByLabel('Confirm password').fill('hunter2hunter2')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.locator('[aria-label^="Account"]')).toBeVisible()
    await page.evaluate(() => localStorage.removeItem('lilac-welcomed'))
    await page.reload()
    await expect(page.locator('[aria-label^="Account"]')).toBeVisible()
    await page.waitForTimeout(800)
    await expect(page.getByRole('dialog', { name: 'Welcome to Lilac' })).toHaveCount(0)
  })
})
