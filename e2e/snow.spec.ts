import { test, expect } from '@playwright/test'
import { goto, open } from './helpers'

test('snow falls behind the views, can be turned off, and stays out of the way of the contents', async ({ page }) => {
  await open(page)
  const snow = page.locator('canvas[data-snow]')
  for (const v of ['Pond', 'List', 'Priority', 'Gravity', 'Spatial']) {
    await goto(page, v)
    await expect(snow).toHaveCount(1)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `test-results/snow-${v}.png` })
  }
  // it never takes a click
  await goto(page, 'List')
  expect(await snow.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none')
  // and it is a setting
  await page.getByRole('button', { name: 'My settings' }).click()
  await page.getByRole('switch', { name: /Falling snow/ }).click()
  await expect(snow).toHaveCount(0)
})
