import { expect, test } from '@playwright/test'
import { goto, open, saved, taskNamed } from './helpers'

test.describe('right-click menus', () => {
  test.use({ viewport: { width: 1300, height: 900 } })
  test.beforeEach(async ({ page }) => {
    await open(page)
    await goto(page, 'List')
  })

  test('a task: Duplicate and Mark done from its menu', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('Sweep floor')
    await page.keyboard.press('Enter')
    await page.getByLabel('Task details').getByRole('button', { name: 'Ok' }).click()
    const row = page.locator('[data-lift-id^="task:"]').filter({ hasText: 'Sweep floor' }).first()
    await row.click({ button: 'right' })
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()
    await menu.getByRole('menuitem', { name: 'Duplicate' }).click()
    await expect.poll(async () => (await taskNamed(page, 'Sweep floor 2'))?.id).toBeTruthy()
    await expect(menu).toHaveCount(0)
    await page.locator('[data-lift-id^="task:"]').filter({ has: page.getByText('Sweep floor', { exact: true }) }).first().click({ button: 'right' })
    const box = page.getByRole('menu').getByRole('menuitemcheckbox', { name: 'Complete task' })
    await expect(box).toHaveAttribute('aria-checked', 'false')
    await box.click()
    await expect.poll(async () => (await taskNamed(page, 'Sweep floor'))?.status).toBe('done')
    // the menu stays and the box turns into "Completed"
    const done = page.getByRole('menu').getByRole('menuitemcheckbox', { name: 'Completed' })
    await expect(done).toHaveAttribute('aria-checked', 'true')
    await done.click()
    await expect.poll(async () => (await taskNamed(page, 'Sweep floor'))?.status).not.toBe('done')
  })

  test('a submenu opens in place and Escape closes the menu', async ({ page }) => {
    await page.locator('[data-lift-id^="task:"]').first().click({ button: 'right' })
    const menu = page.getByRole('menu')
    await menu.getByRole('menuitem', { name: 'Remind me' }).click()
    await expect(menu.getByRole('menuitem', { name: 'In an hour' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
  })

  test('a group in the sidebar offers its own actions', async ({ page }) => {
    await page.locator('[data-folder-row]').first().click({ button: 'right' })
    const menu = page.getByRole('menu')
    for (const n of ['Show only this group', 'Add a task here', 'New subgroup', 'Rename', 'Delete']) await expect(menu.getByRole('menuitem', { name: n })).toBeVisible()
  })

  test('a group\'s Color and Flower open as grids in the menu and apply at once', async ({ page }) => {
    const row = page.locator('[data-folder-row]').first()
    const id = (await row.getAttribute('data-folder-row'))!
    await row.click({ button: 'right' })
    await page.getByRole('menu').getByRole('menuitem', { name: 'Color' }).click()
    await page.getByRole('menu').getByRole('button', { name: 'Color 20', exact: true }).click()
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect.poll(async () => (await saved(page))!.folders.find((f) => f.id === id)?.hue).toBe(20)
    await row.click({ button: 'right' })
    await page.getByRole('menu').getByRole('menuitem', { name: 'Flower' }).click()
    await expect(page.getByRole('menu').getByRole('listbox', { name: 'Flower' }).getByRole('option').first()).toBeVisible()
  })

  test('empty space offers New task, and a text box keeps the browser menu', async ({ page }) => {
    await page.locator('main [data-ctx-blank]').click({ button: 'right', position: { x: 4, y: 4 } })
    await expect(page.getByRole('menu').getByRole('menuitem', { name: 'New task' })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await page.getByRole('textbox', { name: 'Search', exact: true }).click({ button: 'right' })
    await expect(page.getByRole('menu')).toHaveCount(0)
  })

  for (const view of ['Pond', 'Priority', 'Gravity', 'Progress', 'Calendar', 'Timeline']) {
    test(`a task in ${view} has the task menu`, async ({ page }) => {
      await goto(page, view)
      await page.waitForTimeout(600)
      await page.locator('[data-ctx^="task:"], [data-task-id], [data-lift-id^="task:"]').first().click({ button: 'right', force: true })
      await expect(page.getByRole('menu').getByRole('menuitem', { name: 'Duplicate' })).toBeVisible()
    })
  }

  test('a person in the address book and a day in the calendar', async ({ page }) => {
    await goto(page, 'Address book')
    await page.locator('[data-ctx^="person:"]').first().click({ button: 'right' })
    await expect(page.getByRole('menu').getByRole('menuitem', { name: 'Add a task for them' })).toBeVisible()
    await page.keyboard.press('Escape')
    await goto(page, 'Calendar')
    await page.locator('[data-drop^="day:"]').first().click({ button: 'right', position: { x: 4, y: 4 } })
    await expect(page.getByRole('menu').getByRole('menuitem', { name: 'New task on this day' })).toBeVisible()
  })

  test('a sidebar person: the name shows their tasks, the picture opens their card', async ({ page }) => {
    const row = page.locator('aside [data-lift-id^="person:"]').first()
    const name = (await row.locator('span.truncate').first().textContent())!.trim()
    await row.getByRole('button', { name: /’s card$/ }).click()
    await expect(page.getByRole('dialog').filter({ hasText: name }).first()).toBeVisible()
    await page.keyboard.press('Escape')
    await row.locator('span.truncate').first().click()
    await expect.poll(async () => (await saved(page))!.settings && (await page.evaluate(() => document.querySelector('aside [data-lift-id^="person:"]')?.className ?? ''))).toContain('bg-white/70')
  })
})
