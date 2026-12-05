import { expect, test } from '@playwright/test'
import { goto, open, taskNamed } from './helpers'

test('a task can be given a size, and choosing the same one again clears it', async ({ page }) => {
  await open(page)
  await goto(page, 'List')
  await page.keyboard.press('n')
  await page.keyboard.type('Build a deck for the back door')
  await page.keyboard.press('Enter')
  const dialog = page.getByLabel('Task details')
  expect((await taskNamed(page, 'Build a deck for the back door'))?.size ?? null).toBeNull()
  await dialog.getByRole('radio', { name: 'Big', exact: true }).click()
  await expect(dialog.getByText('days or more')).toBeVisible()
  await expect.poll(async () => (await taskNamed(page, 'Build a deck for the back door'))?.size).toBe('big')
  await dialog.getByRole('radio', { name: 'Big', exact: true }).click()
  await expect.poll(async () => (await taskNamed(page, 'Build a deck for the back door'))?.size ?? null).toBeNull()
  await dialog.getByRole('radio', { name: 'Quick', exact: true }).click()
  await expect.poll(async () => (await taskNamed(page, 'Build a deck for the back door'))?.size).toBe('quick')
})
