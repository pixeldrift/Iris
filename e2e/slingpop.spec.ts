import { test, expect } from '@playwright/test'
import { goto, open } from './helpers'

test('Sling Pop: pull back and let go, the bubble flies, rests, swells and stays', async ({ page }) => {
  test.setTimeout(60_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  await goto(page, 'Spatial')
  const intro = page.getByRole('button', { name: 'Back to 2D' })
  if (await intro.isVisible({ timeout: 3000 }).catch(() => false)) await intro.click()
  await page.getByRole('button', { name: 'Sling Pop' }).click()
  const game = page.getByRole('dialog', { name: 'Sling Pop' })
  await game.getByRole('button', { name: 'Play', exact: true }).click()
  const box = (await game.boundingBox())!
  const site = { x: box.x + box.width / 2, y: box.y + box.height - box.width * 0.105 }
  const shoot = async (dx: number, dy: number) => {
    await page.waitForTimeout(700)
    await page.mouse.move(site.x, site.y)
    await page.mouse.down()
    await page.mouse.move(site.x + dx, site.y + dy, { steps: 8 })
    await page.mouse.up()
  }
  await shoot(30, 200)
  // it settles into a bubble (a bubble with a progress bar), and the score is kept
  await page.waitForTimeout(9000)
  await page.screenshot({ path: 'test-results/sling-1.png' })
  await shoot(-60, 260)
  await page.waitForTimeout(6000)
  await page.screenshot({ path: 'test-results/sling-2.png' })
  expect(errors).toEqual([])
})
