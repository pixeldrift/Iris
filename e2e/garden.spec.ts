import { expect, test } from '@playwright/test'
import { goto, open } from './helpers'

test.describe('the Garden', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
    await goto(page, 'Garden')
  })

  test('starts at Level 1 with an empty shelf of forty trophies in four groups, and a Secrets shelf that gives nothing away', async ({ page }) => {
    await expect(page.locator('header h2')).toHaveText('Garden')
    await expect(page.getByRole('heading', { name: 'Level 1' })).toBeVisible()
    await expect(page.getByText('0 of 40')).toBeVisible()
    for (const g of ['First steps', 'Exploring', 'Doing', 'Rhythm']) await expect(page.getByText(g, { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /not earned yet/ })).toHaveCount(40)
    await expect(page.getByText('none found yet')).toBeVisible()
    // an unfound secret's card says nothing about how to earn it
    await page.getByRole('button', { name: 'A secret trophy, not found yet' }).click()
    const card = page.getByRole('dialog', { name: 'A secret trophy' })
    await expect(card).toContainText('You’ll know when you stumble on it.')
    await expect(card).not.toContainText('Earned')
    await page.keyboard.press('Escape')
    await expect(card).toHaveCount(0)
  })

  test('a trophy card shows how to earn it, one card at a time, closed with the X', async ({ page }) => {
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
    await expect(page.getByText('Trophy: Hello, pond')).toBeVisible({ timeout: 12_000 })
    await page.getByRole('button', { name: 'Close' }).first().click({ timeout: 2000 }).catch(() => {})
    await page.keyboard.press('Escape')
    await goto(page, 'Garden')
    await expect(page.getByText('1 of 40')).toBeVisible()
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

  test('with trophies switched off in settings, making a task earns nothing', async ({ page }) => {
    await page.getByRole('button', { name: 'My settings' }).first().click()
    await page.getByRole('switch', { name: /Trophies and points/ }).click()
    await page.getByRole('button', { name: 'Close settings' }).click()
    await page.keyboard.press('n')
    await page.keyboard.type('Quietly made')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(1500)
    await expect(page.getByText('Trophy: Hello, pond')).toHaveCount(0)
    await goto(page, 'Garden')
    await expect(page.getByText('0 of 40')).toBeVisible()
  })
})
