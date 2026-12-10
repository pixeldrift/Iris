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
