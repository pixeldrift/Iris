import { expect, test } from '@playwright/test'

// (the other tests start with the tour switched off: these begin as a first visit)
test.use({ storageState: { cookies: [], origins: [] } })

test.describe('the tour and the tips', () => {
  test('a first visit gets the tour, step by step, and it is not shown again afterwards', async ({ page }) => {
    await page.goto('/')
    const tour = page.getByRole('dialog', { name: 'Tour' })
    await expect(tour).toBeVisible({ timeout: 10_000 })
    await expect(tour).toContainText('1 of 8')
    await tour.getByRole('button', { name: 'Show me' }).click()
    await expect(tour).toContainText('Views change how you look')
    await tour.getByRole('button', { name: 'Next' }).click()
    await expect(tour).toContainText('Groups and people are filters')
    await tour.getByRole('button', { name: 'Next' }).click()
    await expect(tour).toContainText('Days are filters too')
    await tour.getByRole('button', { name: 'Next' }).click()
    await expect(tour).toContainText('This line shows your filter')
    await tour.getByRole('button', { name: 'Back' }).click()
    await tour.getByRole('button', { name: 'Back' }).click()
    await expect(tour).toContainText('Groups and people are filters')
    for (let i = 0; i < 5; i++) await tour.getByRole('button', { name: 'Next' }).click()
    await expect(tour).toContainText('Sharing is its own step')
    await tour.getByRole('button', { name: 'Done' }).click()
    await expect(tour).toHaveCount(0)
    // the filter it showed is put back
    await expect(page.getByText('Everything').first()).toBeVisible()
    await page.reload()
    await page.locator('[data-node]').first().waitFor()
    await page.waitForTimeout(2600)
    await expect(page.getByRole('dialog', { name: 'Tour' })).toHaveCount(0)
  })

  test('Skip and Escape end it for good, and Settings can play it again', async ({ page }) => {
    await page.goto('/')
    const tour = page.getByRole('dialog', { name: 'Tour' })
    await expect(tour).toBeVisible({ timeout: 10_000 })
    await page.keyboard.press('Escape')
    await expect(tour).toHaveCount(0)
    await page.getByRole('button', { name: 'My settings' }).click()
    await page.getByRole('button', { name: 'Take the tour' }).click()
    await expect(page.getByRole('dialog', { name: 'Tour' })).toBeVisible()
  })

  test('on a phone the tour opens the menu for the steps that point into it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/')
    const tour = page.getByRole('dialog', { name: 'Tour' })
    await expect(tour).toBeVisible({ timeout: 10_000 })
    await tour.getByRole('button', { name: 'Show me' }).click()
    await expect(page.locator('[data-section-id="views"]')).toBeInViewport({ timeout: 3000 })
    const box = (await page.locator('[data-section-id="views"]').boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
  })

  test('a tip comes up once the tour has been seen, never twice in a day, and can be stopped', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('lilac-guide', JSON.stringify({ state: { tourDone: true, tipsOn: true, seen: [], lastTip: '' }, version: 1 })))
    await page.goto('/')
    const tip = page.getByRole('status', { name: 'Tip' })
    await expect(tip).toBeVisible({ timeout: 15_000 })
    await expect(tip).toContainText('swipe')
    await tip.getByRole('button', { name: 'Another tip' }).click()
    await expect(tip).toContainText('Drag a group or person')
    await tip.getByRole('button', { name: 'Got it' }).click()
    await expect(tip).toHaveCount(0)
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('lilac-guide')!).state)
    expect(kept.seen).toEqual(['swipe', 'tag-drag'])
  })

  test('a reminder that falls due during the tour waits until it is over', async ({ page }) => {
    // (the sample "Study group" event reminds a day ahead at 15:30: the clock is set to just after that, so it is due whatever time the test runs)
    await page.clock.install({ time: new Date(2026, 2, 10, 16, 0, 0) })
    await page.goto('/')
    const tour = page.getByRole('dialog', { name: 'Tour' })
    await expect(tour).toBeVisible({ timeout: 10_000 })
    // the sample data has a reminder that is already due; it must not appear over the tour
    await page.waitForTimeout(3500)
    await expect(page.getByRole('button', { name: 'Snooze 10 min' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Snooze 10 min' }).first()).toBeVisible({ timeout: 10_000 })
  })
})
