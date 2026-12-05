import { expect, test, type Page } from '@playwright/test'
import { goto, open, saved } from './helpers'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

/** The ids of the pictures kept in this browser. */
const kept = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const req = indexedDB.open('lilac-images')
        req.onerror = () => resolve([])
        req.onsuccess = () => {
          const db = req.result
          if (!db.objectStoreNames.contains('blobs')) return resolve([])
          const all = db.transaction('blobs').objectStore('blobs').getAllKeys()
          all.onsuccess = () => resolve(all.result.map(String))
          all.onerror = () => resolve([])
        }
      }),
  )


test.describe('a photo behind the Pond and Spatial', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
  })

  test('none to begin with; chosen from the Pond itself, shown, and removing it deletes it from storage', async ({ page }) => {
    await expect(page.locator('[data-backdrop]')).toHaveCount(0)
    await page.getByRole('button', { name: 'Background photo' }).click()
    await expect(page.getByRole('checkbox', { name: 'Use for all backgrounds' })).toBeChecked()
    await page.getByLabel('Choose a background photo').setInputFiles({ name: 'sky.png', mimeType: 'image/png', buffer: PNG })
    await expect(page.getByRole('slider', { name: /How much of the photo shows through/ })).toBeVisible()
    await expect(page.locator('[data-backdrop="pond"]')).toBeAttached()
    const id = (await saved(page))!.settings.backdrops.all.id as string
    expect(id).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(await kept(page)).toContain(id)
    await page.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(page.locator('[data-backdrop]')).toHaveCount(0)
    await expect.poll(() => kept(page)).not.toContain(id)
    expect((await saved(page))!.settings.backdrops.all.id).toBeNull()
  })

  test('changing the photo deletes the old one', async ({ page }) => {
    await page.getByRole('button', { name: 'Background photo' }).click()
    await page.getByLabel('Choose a background photo').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG })
    await expect(page.locator('[data-backdrop="pond"]')).toBeAttached()
    const first = (await saved(page))!.settings.backdrops.all.id as string
    await page.getByLabel('Choose a background photo').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: PNG })
    await expect.poll(async () => (await saved(page))!.settings.backdrops.all.id).not.toBe(first)
    await expect.poll(() => kept(page)).not.toContain(first)
    expect(await kept(page)).toHaveLength(1)
  })

  test('"use for all backgrounds": one photo behind the Pond and flat Spatial; off, each has its own, and removing one leaves the other', async ({ page }) => {
    await page.getByRole('button', { name: 'Background photo' }).click()
    await page.getByLabel('Choose a background photo').setInputFiles({ name: 'sky.png', mimeType: 'image/png', buffer: PNG })
    await expect(page.locator('[data-backdrop="pond"]')).toBeAttached()
    await page.keyboard.press('Escape')
    await goto(page, 'Spatial')
    await expect(page.locator('[data-backdrop="spatial"]')).toBeAttached({ timeout: 8000 })
    // in Spatial's own settings the same photo is there; unticking gives each view its own
    await page.getByRole('button', { name: 'Spatial settings' }).click()
    await page.getByRole('checkbox', { name: 'Use for all backgrounds' }).uncheck()
    await expect(page.locator('[data-backdrop="spatial"]')).toBeAttached()
    await page.getByRole('button', { name: 'Remove', exact: true }).click() // the flat Spatial view's own
    await expect(page.locator('[data-backdrop="spatial"]')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await goto(page, 'Pond')
    await expect(page.locator('[data-backdrop="pond"]')).toBeAttached() // (the Pond keeps its photo, and so its stored picture)
    const s = (await saved(page))!.settings.backdrops
    expect(await kept(page)).toContain(s.pond.id)
  })
})
