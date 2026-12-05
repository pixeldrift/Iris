import { expect, test } from '@playwright/test'

test('Gravity view lists tasks in layers and sizes by arrow keys', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Gravity/ }).first().click()
  await expect(page.locator('[data-layer]').first()).toBeVisible()
  const bubble = page.locator('[data-task-id] [role=button]').first()
  await expect(bubble).toBeVisible()
  await bubble.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-layer="small"]')).toBeVisible()
})
