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

test('tapping the tank adds a task in the layer tapped', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Gravity/ }).first().click()
  const layer = page.locator('[data-layer="big"]')
  await expect(layer).toBeVisible()
  const box = (await layer.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 8)
  await page.getByRole('dialog').getByRole('textbox').first().fill('Water the ferns')
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-task-id]', { hasText: 'Water the ferns' })).toBeVisible()
})

test('dragging a bubble sideways names the size it will become, with an arrow when it changes layer', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Gravity/ }).first().click()
  const b = (await page.locator('[data-task-id] [role=button]').first().boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2 + 160, b.y + b.height / 2, { steps: 12 })
  await expect(page.locator('[aria-live=polite]').filter({ hasText: /Big|Medium|Small|Quick/ })).toBeVisible()
  await page.mouse.up()
})
