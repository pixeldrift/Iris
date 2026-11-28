import { expect, test } from '@playwright/test'
import { goto, open, taskNamed } from './helpers'

test.describe('the task and notion panels', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
    await goto(page, 'List')
  })

  test('a task panel runs: group, when (with a time), repeats, notes, then the sliders side by side @smoke', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('Pay rent')
    await page.keyboard.press('Enter')
    const dialog = page.getByLabel('Task details')
    const y = async (name: string | RegExp) => (await dialog.getByText(name).first().boundingBox())!.y
    // the order, top down
    const due = await y(/^Day/)
    const repeats = await y(/^Repeat/)
    const notes = (await dialog.getByRole('textbox', { name: 'Notes', exact: true }).boundingBox())!.y
    const sliders = (await dialog.getByRole('slider', { name: 'How much it matters' }).boundingBox())!.y
    expect(due).toBeLessThan(repeats)
    expect(repeats).toBeLessThan(notes)
    expect(notes).toBeLessThan(sliders)
    // the two sliders share a line
    const urgent = (await dialog.getByRole('slider', { name: 'How urgent it is' }).boundingBox())!.y
    expect(Math.abs(urgent - sliders)).toBeLessThan(6)
    // repeats are folded away until wanted, and do not say "Repeats" a second time inside
    await expect(dialog.getByRole('radiogroup', { name: 'Repeat' })).toHaveCount(0)
    await dialog.getByRole('button', { name: /^Repeat/ }).click()
    await expect(dialog.getByRole('radiogroup', { name: 'Repeat' })).toBeVisible()
    await expect(dialog.getByText(/^Repeat/)).toHaveCount(1)
  })

  test('setting the deadline brings a reminder with it, and a removed one stays removed', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('Send the form')
    await page.keyboard.press('Enter')
    const dialog = page.getByLabel('Task details')
    // "Deadline" is the date it is due by: a date, and a time that is optional
    await expect(dialog.getByText(/^Deadline/)).toBeVisible()
    await dialog.getByText(/^Deadline/).locator('xpath=..').getByRole('button').first().click()
    const day0 = new Date(Date.now() + 3 * 86400_000).getDate()
    // (the first of the next month also appears, greyed, at the end of this month's grid: take the last match when the date has rolled over)
    const days = page.locator('[data-popover]').getByRole('button', { name: new RegExp(`^${day0}$`) })
    await (day0 < new Date().getDate() ? days.last() : days.first()).click()
    await expect.poll(async () => (await taskNamed(page, 'Send the form'))?.due).toBeTruthy()
    await expect.poll(async () => (await taskNamed(page, 'Send the form'))?.dueRemindAt).toBeTruthy() // (the morning of)
    expect((await taskNamed(page, 'Send the form'))?.dueRemindBefore).toBe(0)
    // taken away, it is not put back when the date changes
    await dialog.getByRole('button', { name: /Remove remind me/i }).click()
    await expect.poll(async () => (await taskNamed(page, 'Send the form'))?.dueRemindAt ?? null).toBeNull()
    await dialog.getByText(/^Deadline/).locator('xpath=..').getByRole('button').first().click()
    const day5 = new Date(Date.now() + 5 * 86400_000).getDate()
    const days5 = page.locator('[data-popover]').getByRole('button', { name: new RegExp(`^${day5}$`) })
    await (day5 < new Date().getDate() ? days5.last() : days5.first()).click()
    await page.waitForTimeout(400)
    expect((await taskNamed(page, 'Send the form'))?.dueRemindAt ?? null).toBeNull()
  })

  test('every box folds away from its whole title row, and the stage sits under the progress slider, below the notes', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('Fold me')
    await page.keyboard.press('Enter')
    const dialog = page.getByLabel('Task details')
    await page.waitForTimeout(800) // (the panel slides in)
    const where = dialog.getByRole('region', { name: 'Where' })
    await expect(where.getByRole('textbox', { name: 'Where' })).toBeVisible()
    // anywhere along the title row works (here, the far right where the arrow is)
    const head = (await where.getByRole('button').first().boundingBox())!
    await page.mouse.click(head.x + head.width - 4, head.y + head.height / 2)
    await expect(where.getByRole('textbox', { name: 'Where' })).toHaveCount(0)
    await where.getByRole('button', { name: 'Where' }).click()
    await expect(where.getByRole('textbox', { name: 'Where' })).toBeVisible()
    // order: notes, then progress with its stage right under the slider, then priority
    const y = async (l: import('@playwright/test').Locator) => (await l.boundingBox())!.y
    const notes = await y(dialog.getByRole('textbox', { name: 'Notes', exact: true }))
    const slider = await y(dialog.getByRole('slider', { name: 'Progress' }))
    const stage = await y(dialog.getByRole('button', { name: 'Not started' }))
    const priority = await y(dialog.getByRole('slider', { name: 'How much it matters' }))
    expect(notes).toBeLessThan(slider)
    expect(slider).toBeLessThan(stage)
    expect(stage).toBeLessThan(priority)
  })

  test('a box left folded stays folded for the next item and after a reload', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('First')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(800)
    let dialog = page.getByLabel('Task details')
    await dialog.getByRole('button', { name: 'Where' }).click()
    await expect(dialog.getByRole('textbox', { name: 'Where' })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Ok', exact: true }).click()
    await page.keyboard.press('n')
    await page.keyboard.type('Second')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(800)
    dialog = page.getByLabel('Task details')
    await expect(dialog.getByRole('region', { name: 'Where' })).toBeVisible()
    await expect(dialog.getByRole('textbox', { name: 'Where' })).toHaveCount(0) // (still folded)
    await page.reload()
    await page.getByRole('button', { name: 'Dismiss' }).click({ timeout: 2500 }).catch(() => {})
    await goto(page, 'List')
    await page.locator('[data-lift-id^="task:"]').first().waitFor()
    await page.getByText('Second', { exact: true }).first().click()
    await expect(page.getByLabel('Task details').getByRole('region', { name: 'Where' })).toBeVisible()
    await expect(page.getByLabel('Task details').getByRole('textbox', { name: 'Where' })).toHaveCount(0)
    await page.getByLabel('Task details').getByRole('button', { name: 'Where' }).click() // (opened again, for the other tests)
  })

  test('a notion has only where it belongs, a big notes box and a picture', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('notion: a line for a poem')
    await page.keyboard.press('Enter')
    const dialog = page.getByLabel('Task details')
    await expect(dialog.getByRole('textbox', { name: 'Notes', exact: true })).toBeVisible()
    await expect(dialog.getByRole('button', { name: /Add images/ })).toBeVisible()
    // (every item has a check mark now, a notion's included)
    for (const gone of [/^Day/, /^Deadline/, /Remind me/, /Repeat/, /Importance/, /Urgency/, /Stage/, /Assigned to/]) await expect(dialog.getByText(gone)).toHaveCount(0)
    const rows = await dialog.getByRole('textbox', { name: 'Notes', exact: true }).evaluate((e) => (e as HTMLTextAreaElement).rows)
    expect(rows).toBeGreaterThanOrEqual(8)
  })

  test('an event has a check mark too, so it can be ticked off once it is over', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('event: Dinner with Sam')
    await page.keyboard.press('Enter')
    const dialog = page.getByLabel('Task details')
    await expect(dialog.getByRole('button', { name: /Mark (not )?completed/ })).toHaveCount(1)
    await dialog.getByRole('button', { name: 'Ok', exact: true }).click()
  })

  test('a day and a start time do not change the type (it stays a task), and a due time is just as optional', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('Write the report')
    await page.keyboard.press('Enter')
    const dialog = page.getByLabel('Task details')
    expect((await taskNamed(page, 'Write the report'))?.kind).toBe('task')
    // the work day, with a start (an hour to work on it)
    await dialog.getByRole('button', { name: /No date/ }).first().click() // (the scheduled day)
    const pop = page.locator('[data-popover]')
    const day = new Date(Date.now() + 2 * 86400_000).getDate()
    await pop.getByRole('button', { name: new RegExp(`^${day}$`) }).first().click()
    await expect.poll(async () => (await taskNamed(page, 'Write the report'))?.day).toBeTruthy()
    await dialog.getByText('–None–').first().click()
    await page.getByRole('listbox', { name: 'Hour' }).getByRole('option', { name: '3', exact: true }).nth(3).click()
    await page.getByRole('listbox', { name: 'AM or PM' }).getByRole('option', { name: 'PM' }).nth(3).click()
    await expect.poll(async () => (await taskNamed(page, 'Write the report'))?.time).toBeTruthy()
    expect((await taskNamed(page, 'Write the report'))?.kind).toBe('task') // (scheduling never changes what it is)
    // The deadline's time is optional too, and says "Any time"
    await expect(dialog.getByText('Any time')).toBeVisible()
  })
})
