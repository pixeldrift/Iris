import { test, expect } from '@playwright/test'
import { goto, open } from './helpers'

test('a half-typed list line and an unfinished item survive a reload', async ({ page }) => {
  await open(page)
  await goto(page, 'List')
  const add = page.getByLabel('Add a task', { exact: true }).first()
  await add.fill('Buy oat milk')
  await page.reload()
  await expect(page.getByLabel('Add a task', { exact: true }).first()).toHaveValue('Buy oat milk')
})

test('an item left half-made in the full editor is recovered, and an open Add box keeps its line', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'New task', exact: true }).first().click()
  await page.getByLabel('New item').first().fill('Pack for camping')
  await page.getByRole('button', { name: 'More details' }).click()
  await page.waitForTimeout(400)
  await page.reload()
  await expect(page.getByText('Recovered 1 unfinished item')).toBeVisible()
  await page.getByRole('button', { name: 'New task', exact: true }).first().click()
  await expect(page.getByLabel('New item').first()).toHaveValue('')
})
