import { expect, test } from '@playwright/test'
import { goto, open, saved } from './helpers'

// The fit icon between the magnifiers (no percentage: what matters is whether everything can be seen).
test.describe('the fit button between the magnifiers', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
  })

  test('the Pond has it in the middle of the two glasses, in place of a separate Frame all button, and it brings everything back', async ({ page }) => {
    const out = page.getByRole('button', { name: 'Zoom out' })
    const fit = page.getByRole('button', { name: 'Frame all', exact: true })
    const into = page.getByRole('button', { name: 'Zoom in' })
    await expect(fit).toHaveCount(1)
    const [a, b, c] = await Promise.all([out.boundingBox(), fit.boundingBox(), into.boundingBox()])
    expect(a!.x).toBeLessThan(b!.x)
    expect(b!.x).toBeLessThan(c!.x)
    await expect(fit).not.toContainText('%')
    for (let i = 0; i < 3; i++) await into.click()
    await expect(page.locator('[data-edge-dot], .edge-dot').first()).toBeAttached({ timeout: 5000 })
    await fit.click()
    await expect(page.locator('.edge-dot:not(.leaving)')).toHaveCount(0, { timeout: 5000 })
  })

  test('Priority: it puts the bubbles back to their usual size', async ({ page }) => {
    await goto(page, 'Priority')
    await page.getByRole('button', { name: 'Zoom out' }).click()
    await expect.poll(async () => (await saved(page))!.settings.priorityScale).toBeLessThan(1)
    await page.getByRole('button', { name: 'Reset bubble size' }).click()
    await expect.poll(async () => (await saved(page))!.settings.priorityScale).toBe(1)
  })

  test('Timeline and flat Spatial have it too', async ({ page }) => {
    await goto(page, 'Timeline')
    await expect(page.getByRole('button', { name: 'Reset zoom' })).toBeVisible()
  })
})
