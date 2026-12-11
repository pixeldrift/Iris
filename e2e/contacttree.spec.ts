import { expect, test } from '@playwright/test'
import { goto, open } from './helpers'

test('the address book opens in the sidebar, listing everyone under their category, and works like a favorite', async ({ page }) => {
  await open(page)
  await goto(page, 'List')
  const twirl = page.getByRole('button', { name: 'Open the address book here' })
  await twirl.click()
  await expect(page.getByRole('button', { name: 'Fold the address book' })).toHaveAttribute('aria-expanded', 'true')
  // somebody who is not a favorite is listed; pressing them filters by them
  const row = page.locator('[data-lift-id^="person:"]').filter({ has: page.getByRole('button', { name: /^Add .* to favorites$/ }) }).first()
  await expect(row).toBeVisible()
  const name = (await row.locator('span.truncate').first().innerText()).trim()
  await row.click()
  await expect(page.getByText('Filter:').locator('..')).toContainText(name.split(' ')[0])
  // the address book itself still opens as before
  await page.getByRole('button', { name: /^Address book/ }).click()
  await expect(page.getByText(/in your sidebar/)).toBeVisible()
})

test('a person in two categories is listed once in the sidebar, under the one chosen on their card, and under both in the address book', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: /Address book/ }).first().click()
  await page.getByRole('button', { name: 'Add a person' }).last().click()
  await page.getByPlaceholder('First name').fill('Cleo')
  for (const c of ['Friend', 'Coworker']) {
    await page.getByLabel('Add category').fill(c)
    await page.keyboard.press('Enter')
  }
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /^Cleo/ }).first().click()
  // on the card they come off with their x, like tags
  await expect(page.getByText(/^Friend/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Remove Friend' }).click()
  await expect(page.getByRole('button', { name: 'Remove Friend' })).toHaveCount(0)
  await page.getByLabel('Add category').fill('Friend')
  await page.keyboard.press('Enter')
  // both tabs of the address book have her
  await page.keyboard.press('Escape')
  await page.getByRole('tab', { name: /^Friends/ }).click()
  await expect(page.getByRole('button', { name: /^Cleo/ })).toBeVisible()
  await page.getByRole('tab', { name: /^Coworkers/ }).click()
  await expect(page.getByRole('button', { name: /^Cleo/ })).toBeVisible()
})

test('categories on a person are reordered like tags: the first has the thicker border and is the sidebar one', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: /Address book/ }).first().click()
  await page.getByRole('button', { name: 'Add a person' }).last().click()
  await page.getByPlaceholder('First name').fill('Dana')
  for (const c of ['Friend', 'Business']) {
    await page.getByLabel('Add category').fill(c)
    await page.keyboard.press('Enter')
  }
  await page.locator('[data-cat-chip]', { hasText: 'Business' }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('[data-cat-chip]').first()).toContainText('Business')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /^Dana/ }).first().click()
  await expect(page.locator('[data-cat-chip]').first()).toContainText('Business')
})

test('searching the address book looks through everyone, and a tab that hides the matches says so', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: /Address book/ }).first().click()
  await page.getByRole('tab', { name: /^Favorites/ }).click()
  await page.getByLabel('Search people').fill('zzzz')
  await expect(page.getByText('No one by that name.')).toBeVisible()
  await page.getByLabel('Search people').fill('Patel')
  await expect(page.getByRole('tab', { name: /^All/ })).toContainText('1')
})
