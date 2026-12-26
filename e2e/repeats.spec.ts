import { expect, test } from '@playwright/test'
import { goto, open, taskNamed } from './helpers'

test.describe('repeats that end, and skipping one', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
    await goto(page, 'List')
    await page.keyboard.press('n')
    await page.keyboard.type('Feed the starter every day')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('radiogroup', { name: 'Ends' })).toBeVisible()
  })

  test('ends after a number of times, or on a date, or never', async ({ page }) => {
    await page.getByRole('radio', { name: 'After' }).click()
    await expect.poll(async () => (await taskNamed(page, 'Feed the starter'))?.repeat?.count).toBe(10)
    for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Fewer times' }).click()
    await expect.poll(async () => (await taskNamed(page, 'Feed the starter'))?.repeat?.count).toBe(3)
    await expect(page.getByText('Every day, 3 times')).toBeVisible()
    await page.getByRole('radio', { name: 'On a date' }).click()
    await expect.poll(async () => {
      const r = (await taskNamed(page, 'Feed the starter'))?.repeat
      return !!r?.until && r.count === undefined
    }).toBe(true)
    await expect(page.getByText(/^Every day, until /)).toBeVisible()
    await page.getByRole('radiogroup', { name: 'Ends' }).getByRole('radio', { name: 'Never' }).click()
    await expect.poll(async () => {
      const r = (await taskNamed(page, 'Feed the starter'))?.repeat
      return !!r && r.until === undefined && r.count === undefined
    }).toBe(true)
  })

  test('skip the next one, and put it back', async ({ page }) => {
    await page.getByRole('button', { name: /^Skip / }).click()
    await expect.poll(async () => (await taskNamed(page, 'Feed the starter'))?.repeat?.skip?.length).toBe(1)
    const skipped = page.getByLabel('Skipped days')
    await expect(skipped).toContainText('Skipped')
    // the button now offers the day after
    await expect(page.getByRole('button', { name: /^Skip / })).toBeVisible()
    await skipped.getByRole('button', { name: /^Don't skip/ }).click()
    await expect.poll(async () => (await taskNamed(page, 'Feed the starter'))?.repeat?.skip?.length ?? 0).toBe(0)
  })
})

test.describe('goals: so many times, on no particular day', () => {
  test('a repeat can be a goal, each tick is one more time, and it is done once the goal is met', async ({ page }) => {
    await open(page)
    await goto(page, 'List')
    await page.keyboard.press('n')
    await page.keyboard.type('Work out every week')
    await page.keyboard.press('Enter')
    // the repeat box offers it too
    await expect(page.getByRole('button', { name: 'Or: any day, a few times a week' })).toBeVisible()
    const count = page.getByRole('button', { name: /^Count/ })
    if (!(await count.isVisible())) await page.getByRole('button', { name: /^Progress/ }).click()
    await count.click()
    await expect.poll(async () => (await taskNamed(page, 'Work out'))?.repeat?.goal).toBe(3)
    await expect(page.getByText('3 times a week')).toBeVisible()
    await page.keyboard.press('Escape')
    const row = page.locator('[data-card-id]').filter({ hasText: 'Work out' }).first()
    await expect(row).toContainText('Weekly')
    await expect(row).toContainText('0/3')
    for (const n of [1, 2]) {
      await row.getByRole('button', { name: /Completed this one|Mark completed/ }).click()
      await expect(row).toContainText(`${n}/3`)
    }
    await row.getByRole('button', { name: /Completed this one|Mark completed/ }).click()
    await expect.poll(async () => (await taskNamed(page, 'Work out'))?.log.length).toBe(3)
  })
})

test('"3 times a week, any day" is set right in the Repeat box, and starts over each week', async ({ page }) => {
  await open(page)
  await goto(page, 'List')
  await page.keyboard.press('n')
  await page.keyboard.type('Study every week')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Or: any day, a few times a week' }).click()
  await expect.poll(async () => (await taskNamed(page, 'Study'))?.repeat?.goal).toBe(3)
  await expect(page.getByText(/× a week, on any day/)).toBeVisible()
  await page.getByRole('button', { name: 'More a week' }).click()
  await expect.poll(async () => (await taskNamed(page, 'Study'))?.repeat?.goal).toBe(4)
  await page.getByRole('button', { name: 'Fewer a week' }).click()
  await page.keyboard.press('Escape')
  const row = page.locator('[data-card-id]').filter({ hasText: 'Study' }).first()
  await expect(row).toContainText('0/3')
  // last week's times do not count toward this week (the count is by the week of each date)
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('lilac-v1')!)
    const d = new Date(Date.now() - 8 * 864e5)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    raw.state.tasks.find((t: { title: string }) => t.title.startsWith('Study')).log = [iso, iso, iso]
    localStorage.setItem('lilac-v1', JSON.stringify(raw))
  })
  await page.reload()
  await goto(page, 'List')
  await expect(page.locator('[data-card-id]').filter({ hasText: 'Study' }).first()).toContainText('0/3')
})
