import { expect, test } from '@playwright/test'
import { goto, open } from './helpers'

// The percent between the magnifiers: shows how far in the view is, and one tap on it does the sensible thing for that view.
test.describe('the zoom percent', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
  })

  test('in the Pond it follows the zoom, and tapping it frames everything (the old Frame all button)', async ({ page }) => {
    const pill = page.getByRole('button', { name: /^Frame all \(zoom \d+%\)/ })
    await expect(pill).toBeVisible()
    await expect(page.getByRole('button', { name: /^Frame all$/ })).toHaveCount(0) // (no separate button any more)
    await pill.click()
    await page.waitForTimeout(300)
    const fitted = await pill.innerText() // (what framing everything comes to for these bubbles)
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).click()
    await expect.poll(() => pill.innerText()).not.toBe(fitted)
    await pill.click()
    await expect.poll(() => pill.innerText(), { timeout: 5000 }).toBe(fitted)
  })

  test('in Priority it is the bubble size, and tapping it goes back to 100%', async ({ page }) => {
    await goto(page, 'Priority')
    const pill = page.getByRole('button', { name: /^Reset bubble size \(zoom \d+%\)/ })
    await expect(pill).toHaveText('100%')
    await page.getByRole('button', { name: 'Zoom out' }).click()
    await expect(pill).not.toHaveText('100%')
    await pill.click()
    await expect(pill).toHaveText('100%')
  })

  test('in Timeline it is the zoom, and tapping it goes back to 100%', async ({ page }) => {
    await goto(page, 'Timeline')
    const pill = page.getByRole('button', { name: /^Reset zoom \(zoom \d+%\)/ })
    await expect(pill).toHaveText('100%')
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await expect(pill).not.toHaveText('100%')
    await pill.click()
    await expect(pill).toHaveText('100%')
  })
})
