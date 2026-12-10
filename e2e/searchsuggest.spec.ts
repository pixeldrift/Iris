import { expect, test } from '@playwright/test'
import { goto, open } from './helpers'

test('searching suggests groups and people, and taking one filters by it', async ({ page }) => {
  await open(page)
  await goto(page, 'List')
  await page.keyboard.press('/')
  const box = page.getByRole('textbox', { name: 'Search' })
  await box.fill('writ')
  const list = page.getByRole('listbox', { name: 'Filter suggestions' })
  await expect(list.getByRole('option', { name: /Writing/ })).toBeVisible()
  await list.getByRole('option', { name: /Writing/ }).click()
  await expect(page.getByText('Filter:').locator('..')).toContainText('Writing')
  await expect(box).toHaveCount(0)
  // a person, with Tab
  await page.keyboard.press('/')
  await page.getByRole('textbox', { name: 'Search' }).fill('@gran')
  await expect(page.getByRole('option', { name: /Grandma/ })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByText('Filter:').locator('..')).toContainText('Grandma')
})
