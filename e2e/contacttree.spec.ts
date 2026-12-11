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
  for (const c of ['Friends', 'Coworkers']) await page.getByRole('button', { name: c, exact: true }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /^Cleo/ }).first().click()
  // on the card they come off with their x, like tags
  await expect(page.getByRole('button', { name: 'Friends', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Friends', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Friends', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Friends', exact: true }).click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Coworkers', exact: true }).dblclick()
  await expect(page.getByRole('button', { name: 'Coworkers', exact: true })).toHaveAttribute('title', /sidebar lists them/)
  // both tabs of the address book have her
  await page.keyboard.press('Escape')
  await page.getByRole('tab', { name: /^Friends/ }).click()
  await expect(page.getByRole('button', { name: /^Cleo/ })).toBeVisible()
  await page.getByRole('tab', { name: /^Coworkers/ }).click()
  await expect(page.getByRole('button', { name: /^Cleo/ })).toBeVisible()
})

test('categories on a person are toggles; the solid one is the sidebar one, chosen by double-tap or hold', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: /Address book/ }).first().click()
  await page.getByRole('button', { name: 'Add a person' }).last().click()
  await page.getByPlaceholder('First name').fill('Dana')
  for (const c of ['Friends', 'Businesses']) await page.getByRole('button', { name: c, exact: true }).click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Businesses', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /^Dana/ }).first().click()
  await expect(page.getByRole('button', { name: 'Businesses', exact: true })).toHaveAttribute('title', /sidebar lists them/)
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

test('holding a category makes it the primary', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: /Address book/ }).first().click()
  await page.getByRole('button', { name: 'Add a person' }).last().click()
  await page.getByPlaceholder('First name').fill('Eli')
  for (const c of ['Family', 'Friends']) await page.getByRole('button', { name: c, exact: true }).click()
  const friend = page.getByRole('button', { name: 'Friends', exact: true })
  const box = (await friend.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(600)
  await page.mouse.up()
  await expect(friend).toHaveAttribute('title', /sidebar lists them/)
  await expect(friend).toHaveAttribute('aria-pressed', 'true')
})

test('the category tabs can be put in your own order, and a strip too long for the screen shows an arrow', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 800 })
  await open(page)
  await page.getByRole('button', { name: /Address book/ }).first().click()
  await expect(page.getByRole('button', { name: 'Scroll right' })).toBeVisible()
  await page.setViewportSize({ width: 1400, height: 900 })
  const tabs = () => page.locator('[data-cat-tab]').evaluateAll((els) => els.map((e) => (e.textContent ?? '').replace(/\d+$/, '')))
  const before = await tabs()
  expect(before.length).toBeGreaterThan(2)
  const first = (await page.locator('[data-cat-tab]').first().boundingBox())!
  const last = (await page.locator('[data-cat-tab]').last().boundingBox())!
  await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2)
  await page.mouse.down()
  await page.mouse.move(first.x + 4, first.y + first.height / 2, { steps: 10 })
  await page.mouse.up()
  const after = await tabs()
  expect(after[0]).toBe(before.at(-1))
})

test('everyone is in the sidebar tree, favorites too', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Open the address book here' }).click()
  await expect(page.getByRole('button', { name: /Remove .* from favorites/ }).first()).toBeVisible()
})
