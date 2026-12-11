import { expect, test } from '@playwright/test'
import { open } from './helpers'

// a 1x1 pixel PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

test.describe('the address book', () => {
  test.beforeEach(({ page }) => open(page))

  test('a contact can have a portrait, and a small book has no A–Z headings', async ({ page }) => {
    await page.getByRole('button', { name: /Address book/ }).first().click()
    await expect(page.getByRole('heading', { name: 'Address book' })).toBeVisible()
    // four people: nothing to find by letter
    await expect(page.locator('main section h3')).toHaveCount(0)
    // no second "add" beside the people's own add button
    await expect(page.getByRole('button', { name: 'New task' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Add a person' }).last().click()
    await page.getByPlaceholder('First name').fill('Pia')
    await page.getByLabel('Choose a photo').setInputFiles({ name: 'pia.png', mimeType: 'image/png', buffer: PNG })
    await expect(page.getByRole('dialog').locator('img')).toBeVisible()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByRole('button', { name: /^Pia/ }).locator('img')).toBeVisible()
    // it opens as a card of plain text, and Edit turns it into the form
    await page.getByRole('button', { name: /^Pia/ }).click()
    await expect(page.getByRole('heading', { name: 'Pia' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Edit contact' })).toHaveCount(0)
    await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Edit contact' })).toBeVisible()
  })

  test('the calendar month shows dots, not words', async ({ page }) => {
    await page.locator('button', { hasText: /^Calendar/ }).first().click()
    await expect(page.getByRole('img', { name: /items? on / }).first()).toBeVisible()
    // a day's box holds its number and its dots, no titles
    const day = page.getByRole('img', { name: /items? on / }).first().locator('..')
    expect((await day.innerText()).trim()).toMatch(/^\d+$/)
  })

  test('a birthday can be typed, with the year optional, and sits beside the company', async ({ page }) => {
    await page.getByRole('button', { name: /Address book/ }).first().click()
    await page.getByRole('button', { name: 'Add a person' }).last().click()
    await page.getByPlaceholder('First name').fill('Bea')
    const b = page.getByLabel('Birthday', { exact: true })
    await b.fill('march 4th')
    await page.getByLabel('Company').fill('Acme')
    await expect(b).toHaveValue('Mar 4') // read and written back in the chosen style, no year
    await b.fill('4/5/1990')
    await page.getByLabel('Company').click()
    await expect(b).toHaveValue('Apr 5, 1990') // month first, with its year
    await b.fill('someday')
    await page.getByLabel('Company').click()
    await expect(page.getByRole('alert')).toContainText('Try')
    await b.fill('Mar 4')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText(/Acme · .*Birthday Mar 4/)).toBeVisible()
  })

  test('the categories are tabs, below the search that looks through everyone', async ({ page }) => {
    await page.getByRole('button', { name: /Address book/ }).first().click()
    const s = (await page.getByLabel('Search people').boundingBox())!
    const c = (await page.getByRole('tablist', { name: 'Category' }).boundingBox())!
    expect(s.y).toBeLessThan(c.y)
    expect(s.width).toBeLessThan(300)
    await page.getByRole('tab', { name: /^Favorites/ }).click()
    await expect(page.getByRole('tab', { name: /^Favorites/ })).toHaveAttribute('aria-selected', 'true')
  })

  test('a new category can be made from the tabs, and starts empty', async ({ page }) => {
    await page.getByRole('button', { name: /Address book/ }).first().click()
    await page.getByRole('button', { name: 'Add a category' }).click()
    await page.getByLabel('New category name').fill('Climbing')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('tab', { name: /^Climbing/ })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByText(/No one here yet/)).toBeVisible()
    await page.getByRole('tab', { name: /^All/ }).click()
    await expect(page.getByText(/No one here yet/)).toHaveCount(0)
  })

  test('a contact card shows phone and email as links, with company and birthday as plain text', async ({ page }) => {
    await page.getByRole('button', { name: /Address book/ }).first().click()
    await page.getByRole('button', { name: 'Add a person' }).last().click()
    await page.getByPlaceholder('First name').fill('Cleo')
    await page.getByPlaceholder('Phone').fill('8085550142')
    await page.getByPlaceholder('Email').fill('cleo@example.com')
    await page.getByLabel('Company').fill('Reef Labs')
    await page.getByLabel('Birthday', { exact: true }).fill('Mar 4')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.getByRole('button', { name: /^Cleo/ }).first().click()
    const card = page.getByRole('dialog')
    await expect(card.getByRole('link', { name: /555.?0142/ })).toHaveAttribute('href', /^tel:\+?8085550142$/)
    await expect(card.getByRole('link', { name: 'cleo@example.com' })).toHaveAttribute('href', 'mailto:cleo@example.com')
    await expect(card.getByText('Reef Labs')).toBeVisible()
    await expect(card.getByText('Mar 4')).toBeVisible()
    // Cancel in the editor goes back to the card rather than closing
    await card.getByRole('button', { name: 'Edit', exact: true }).click()
    await card.getByRole('button', { name: 'Cancel' }).click()
    await expect(card.getByRole('link', { name: 'cleo@example.com' })).toBeVisible()
  })

  test('tapping a day in the month view opens it, with list-style items and arrows to the next day', async ({ page }) => {
    await page.locator('button', { hasText: /^Calendar/ }).first().click()
    await page.getByRole('img', { name: /items? on / }).first().locator('..').click() // the first day with something on it
    const day = page.getByRole('dialog')
    await expect(day.getByRole('heading')).toContainText(/Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/)
    const before = await day.getByRole('heading').innerText()
    // items carry a checkbox (left) and their type (right), like the list view
    await expect(day.getByRole('button', { name: /Mark completed|Completed this one/ }).first()).toBeVisible()
    await day.getByRole('button', { name: 'Next day' }).click()
    await expect(day.getByRole('heading')).not.toHaveText(before)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('the calendar has the view toggle first; weekends can only be hidden on a phone held upright (none on a single day)', async ({ page }) => {
    await page.locator('button', { hasText: /^Calendar/ }).first().click()
    const heads = page.locator('main').getByText(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/)
    // wide: all seven days always, and no weekends link
    expect(await heads.count()).toBe(7)
    await expect(page.getByRole('button', { name: /weekends/ })).toBeHidden()
    // upright on a phone: the link takes the weekend columns out and puts them back
    await page.setViewportSize({ width: 390, height: 780 })
    const link = page.getByRole('button', { name: 'Hide weekends' })
    await expect(link).toBeVisible()
    await link.click()
    await expect.poll(() => heads.count()).toBe(5)
    // (wide again: still hidden by that switch, but shown faded so rotating the phone gets the control back; the work days are solid)
    await page.setViewportSize({ width: 1000, height: 640 })
    await expect.poll(() => heads.count()).toBe(7)
    const cells = page.locator('[data-month-scroll] [data-drop]')
    await expect(cells.nth(6)).toHaveClass(/opacity-50/) // a Saturday
    await expect(cells.nth(10)).not.toHaveClass(/opacity-/)
    await expect(cells.nth(10)).toHaveClass(/bg-(white|\[#f1ebf8\])( |$)/)
    await page.setViewportSize({ width: 390, height: 780 })
    await page.getByRole('button', { name: 'Show weekends' }).click()
    await expect.poll(() => heads.count()).toBe(7)
    await page.getByRole('button', { name: 'day', exact: true }).click()
    await expect(page.getByRole('button', { name: /weekends/ })).toHaveCount(0)
  })

  test('closing an item opened from a day popup brings the day back, and today, tomorrow and yesterday are named', async ({ page }) => {
    await page.locator('button', { hasText: /^Calendar/ }).first().click()
    await page.getByRole('img', { name: /items? on / }).first().locator('..').click() // the first day with something on it
    const day = page.getByRole('dialog')
    await day.getByRole('button', { name: /Mark completed|Completed this one/ }).first().waitFor()
    await day.locator('.tint').first().click()
    await expect(page.getByRole('dialog', { name: /Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/ })).toHaveCount(0)
    await page.getByRole('button', { name: 'Close' }).first().click()
    await expect(page.getByRole('dialog', { name: /Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/ })).toBeVisible()
  })
})

test.describe('tapping away from an edit keeps it', () => {
  test.beforeEach(({ page }) => open(page))

  test('a new contact and an edited one are saved, not thrown away, when the box is tapped away @smoke', async ({ page }) => {
    await page.getByRole('button', { name: /Address book/ }).first().click()
    await page.getByRole('button', { name: 'Add a person' }).last().click()
    await page.getByPlaceholder('First name').fill('Quinn')
    await page.getByPlaceholder('Phone').fill('5551234567')
    await page.mouse.click(5, 5) // outside the box
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Quinn/ })).toBeVisible()
    // and an existing one, edited then tapped away from
    await page.getByRole('button', { name: /^Quinn/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
    await page.getByPlaceholder('Email').fill('quinn@example.com')
    await page.mouse.click(5, 5)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lilac-v1')!).state.people.find((p: { name: string }) => p.name.startsWith('Quinn')))
    expect(saved.email).toBe('quinn@example.com')
  })
})
