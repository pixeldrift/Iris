import { expect, test } from '@playwright/test'
import { goto, open, taskNamed } from './helpers'

test.describe('the Garden', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
    await goto(page, 'Garden')
  })

  test('starts at Level 1 with an empty shelf of forty-eight achievements in four groups, and a Secrets shelf that gives nothing away', async ({ page }) => {
    await expect(page.locator('header h2')).toHaveText('Garden')
    await expect(page.getByRole('heading', { name: 'Level 1' })).toBeVisible()
    await expect(page.getByText('0 of 48')).toBeVisible()
    for (const g of ['First steps', 'Exploring', 'Doing', 'Rhythm']) await expect(page.getByText(g, { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /not earned yet/ })).toHaveCount(48)
    await expect(page.getByText('none found yet')).toBeVisible()
    // an unfound secret's card says nothing about how to earn it
    await page.getByRole('button', { name: 'A secret achievement, not found yet' }).click()
    const card = page.getByRole('dialog', { name: 'A secret achievement' })
    await expect(card).toContainText('You’ll know when you stumble on it.')
    await expect(card).not.toContainText('Earned')
    await page.keyboard.press('Escape')
    await expect(card).toHaveCount(0)
  })

  test('an achievement card shows how to earn it, one card at a time, closed with the X', async ({ page }) => {
    await page.getByRole('button', { name: /^Hello, pond, not earned yet/ }).click()
    const card = page.getByRole('dialog', { name: 'Hello, pond' })
    await expect(card).toContainText('Create your first task.')
    await expect(card).toContainText('5 points')
    expect(await page.getByRole('dialog').count()).toBe(1)
    await card.getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('making a task earns Hello, pond with a quiet message; the card then shows when it was earned, and points count', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('My very first task')
    await page.keyboard.press('Enter')
    await expect(page.getByText('Achievement: Hello, pond')).toBeVisible({ timeout: 12_000 })
    await page.getByRole('button', { name: 'Close' }).first().click({ timeout: 2000 }).catch(() => {})
    await page.keyboard.press('Escape')
    await goto(page, 'Garden')
    await expect(page.getByText('1 of 48')).toBeVisible()
    await page.getByRole('button', { name: /^Hello, pond, earned/ }).click()
    await expect(page.getByRole('dialog', { name: 'Hello, pond' })).toContainText(/Earned/)
    await page.keyboard.press('Escape')
    await expect(page.getByText(/5 points/).first()).toBeVisible()
  })

  test('the Numbers tab still has the charts, and the choice is remembered', async ({ page }) => {
    await page.getByRole('radio', { name: 'Numbers' }).click()
    await expect(page.getByRole('img', { name: /Items completed/ })).toBeVisible()
    await page.reload()
    await page.locator('aside nav button').first().waitFor()
    await page.getByRole('button', { name: 'Dismiss' }).click({ timeout: 2500 }).catch(() => {})
    await expect(page.getByRole('radio', { name: 'Numbers' })).toBeChecked()
  })

  test('with achievements switched off in settings, making a task earns nothing', async ({ page }) => {
    await page.getByRole('button', { name: 'My settings' }).first().click()
    await page.getByRole('switch', { name: /Achievements and points/ }).click()
    await page.getByRole('button', { name: 'Close settings' }).click()
    await page.keyboard.press('n')
    await page.keyboard.type('Quietly made')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(1500)
    await expect(page.getByText('Achievement: Hello, pond')).toHaveCount(0)
    await goto(page, 'Garden')
    await expect(page.getByText('0 of 48')).toBeVisible()
  })

  test('what someone did before achievements existed is counted once, with a message', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('Done long ago')
    await page.keyboard.press('Enter')
    await expect.poll(async () => !!(await taskNamed(page, 'Done long ago'))).toBe(true)
    // pretend the achievements are new to this device: the task is finished, and nothing has been counted
    await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('lilac-v1')!)
      const t = raw.state.tasks.find((x: { title: string }) => x.title === 'Done long ago')
      t.status = 'done'
      t.completedAt = Date.now() - 3 * 86_400_000
      localStorage.setItem('lilac-v1', JSON.stringify(raw))
      localStorage.removeItem('lilac-trophies')
    })
    await page.reload()
    await page.locator('aside nav button').first().waitFor()
    await goto(page, 'Garden')
    await expect(page.getByText('2 of 48')).toBeVisible({ timeout: 12_000 })
    await expect(page.getByRole('button', { name: /^Tick!, earned/ })).toBeVisible()
  })

  test('a group folds down to its count and unlabelled flowers, and stays folded; the list cannot be moved sideways', async ({ page }) => {
    const header = page.getByRole('button', { name: /^First steps/ })
    await expect(header).toHaveAttribute('aria-expanded', 'true')
    await expect(header).toContainText('0 of 12')
    await expect(page.getByRole('button', { name: /^Hello, pond/ })).toBeVisible()
    await header.click()
    await expect(header).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('button', { name: /^Hello, pond/ })).toHaveCount(0)
    await expect(header).toContainText('0 of 12')
    await page.reload()
    await page.locator('aside nav button').first().waitFor()
    await page.getByRole('button', { name: 'Dismiss' }).click({ timeout: 2500 }).catch(() => {})
    await expect(page.getByRole('button', { name: /^First steps/ })).toHaveAttribute('aria-expanded', 'false')
    // nothing to scroll sideways
    const x = await page.locator('.scroll-soft').filter({ hasText: 'Total completed' }).first().evaluate((el) => ({ over: el.scrollWidth > el.clientWidth + 1, ox: getComputedStyle(el).overflowX }))
    expect(x.ox).toBe('hidden')
    expect(x.over).toBe(false)
  })
})
