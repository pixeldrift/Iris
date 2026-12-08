import { expect, test } from '@playwright/test'
import { goto, open, taskNamed } from './helpers'

test.describe('the thin progress bar is a mini slider, on purpose only', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
    await goto(page, 'List')
    await page.keyboard.press('n')
    await page.keyboard.type('Write report')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
  })

  test('a drag along the bar dials it; across the bar, or a plain tap, does not', async ({ page }) => {
    const bar = page.locator('[data-card-id]').filter({ hasText: 'Write report' }).first().locator('[data-progress-grab]')
    await expect(bar).toHaveCount(1) // (a bar is there even at 0%)
    await bar.scrollIntoViewIfNeeded()
    const box = (await bar.boundingBox())!
    const y = box.y + box.height / 2
    // across the bar (up and down) starting on it: nothing changes
    await page.mouse.move(box.x + box.width / 2, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 2, y + 30, { steps: 6 })
    await page.mouse.up()
    expect((await taskNamed(page, 'Write report'))?.progress ?? 0).toBe(0)
    // along it
    await page.mouse.move(box.x + 4, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.6, y + 1, { steps: 10 })
    await page.mouse.up()
    await expect.poll(async () => (await taskNamed(page, 'Write report'))?.progress ?? 0).toBeGreaterThan(40)
  })
})
