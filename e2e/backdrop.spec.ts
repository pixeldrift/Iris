import { expect, test } from '@playwright/test'
import { goto, open, saved } from './helpers'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

test.describe('a photo behind the Pond and Spatial', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
  })

  test('none to begin with; one photo behind both once chosen, soft, and gone when removed', async ({ page }) => {
    await expect(page.locator('[data-backdrop]')).toHaveCount(0)
    await page.getByRole('button', { name: 'My settings' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Choose a photo for Backdrop photo').setInputFiles({ name: 'sky.png', mimeType: 'image/png', buffer: PNG })
    await expect(dialog.getByRole('slider', { name: /How much of the photo shows through/ })).toBeVisible()
    await page.getByRole('button', { name: 'Close settings' }).click()
    await expect(page.locator('[data-backdrop="pond"]')).toBeAttached()
    await goto(page, 'Spatial')
    await expect(page.locator('[data-backdrop="spatial"]')).toBeAttached({ timeout: 8000 })
    // the picture is kept in the browser, and only its id in the settings
    const s = await saved(page)
    expect(s!.settings.backdrops.all.id).toMatch(/^[A-Za-z0-9_-]+$/)
    await page.getByRole('button', { name: 'My settings' }).click()
    await dialog.getByRole('button', { name: 'Remove', exact: true }).first().click() // (the other "Remove" is the demo data's)
    await page.getByRole('button', { name: 'Close settings' }).click()
    await expect(page.locator('[data-backdrop]')).toHaveCount(0)
  })

  test('with a photo each, taking one away leaves the other', async ({ page }) => {
    await page.getByRole('button', { name: 'My settings' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Choose a photo for Backdrop photo').setInputFiles({ name: 'sky.png', mimeType: 'image/png', buffer: PNG })
    await expect(dialog.getByRole('button', { name: 'Change' })).toBeVisible()
    await dialog.getByRole('switch', { name: /Same photo behind/ }).click()
    // (each starts from the shared photo)
    await expect(dialog.getByRole('button', { name: 'Change' })).toHaveCount(2)
    await dialog.getByRole('button', { name: 'Remove', exact: true }).first().click() // the Pond's
    await page.getByRole('button', { name: 'Close settings' }).click()
    await expect(page.locator('[data-backdrop="pond"]')).toHaveCount(0)
    await goto(page, 'Spatial')
    await expect(page.locator('[data-backdrop="spatial"]')).toBeAttached({ timeout: 8000 })
  })
})
