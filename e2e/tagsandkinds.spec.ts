import { expect, test } from '@playwright/test'
import { goto, open, taskNamed } from './helpers'

test.describe('quick add hints, tags and repeats', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
    await goto(page, 'List')
  })

  test('the box keeps its size when the type changes, and the hint does not repeat the type', async ({ page }) => {
    await page.keyboard.press('n')
    const box = page.locator('div.glass-strong').filter({ has: page.getByLabel('New item') }).first()
    const heights: number[] = []
    for (const k of ['Task', 'Event', 'List', 'Idea']) {
      await page.getByRole('radiogroup', { name: 'Type' }).getByRole('radio', { name: k }).click()
      heights.push(Math.round((await box.boundingBox())!.height))
    }
    expect(new Set(heights).size).toBe(1)
    await expect(page.getByText(/^Idea:/)).toHaveCount(0)
  })

  test('typing #li offers the group that exists, and Tab takes it', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('Water the plants #lif')
    await expect(page.getByRole('option', { name: /#Life/ })).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(page.getByLabel('New item')).toHaveValue('Water the plants #Life ')
  })

  test('a capitalised name from the address book is tagged without typing the @', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('Plan the visit with Grandma')
    await expect(page.getByText('@Grandma', { exact: true })).toBeVisible()
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await taskNamed(page, 'Plan the visit with Grandma'))?.personIds?.length).toBe(1)
  })

  test('the tag box in the details suggests as you type, with no # or @, and finds a word inside a name once three letters are typed', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('Plan the term')
    await page.keyboard.press('Enter')
    const dialog = page.getByLabel('Task details')
    const add = dialog.getByLabel('Add tag')
    const suggested = () => dialog.locator('ul.glass-strong li').filter({ hasNotText: /^New / }).allTextContents()
    await add.pressSequentially('Eng')
    expect((await suggested()).join(' ')).toContain('English 101') // (from the first letters, and no # needed)
    await add.fill('')
    await add.pressSequentially('101')
    expect((await suggested()).join(' ')).toContain('English 101') // (a word later in the name)
    await add.fill('')
    await add.pressSequentially('ng')
    expect((await suggested()).join(' ')).not.toContain('English') // (two letters in the middle of a word are not enough)
    await add.pressSequentially('l')
    expect((await suggested()).join(' ')).toContain('English 101') // (three are)
    await add.fill('Gran')
    expect((await suggested()).join(' ')).toContain('Grandma Rose') // (people the same way, with no @)
  })

  test('tags added in the panel stay in the order they were added', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('Ring about the garden')
    await page.keyboard.press('Enter')
    const dialog = page.getByLabel('Task details')
    const add = dialog.getByLabel('Add tag')
    await add.fill('Grandma')
    await page.keyboard.press('Enter')
    await add.fill('Life')
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await taskNamed(page, 'Ring about the garden'))?.tagOrder?.length).toBe(2)
    const t = (await taskNamed(page, 'Ring about the garden'))!
    expect(t.tagOrder![0]).toBe(t.personIds[0]) // (the person first, as added, though groups used to come first)
  })

  test('adding a repeat keeps it a task, now with a repeat', async ({ page }) => {
    await page.keyboard.press('n')
    await page.keyboard.type('Stretch')
    await page.keyboard.press('Enter')
    const dialog = page.getByLabel('Task details')
    expect((await taskNamed(page, 'Stretch'))?.kind).toBe('task')
    await dialog.getByRole('button', { name: /^Repeat/ }).click()
    await dialog.getByRole('radio', { name: 'Daily' }).click()
    await expect.poll(async () => (await taskNamed(page, 'Stretch'))?.repeat?.freq).toBe('daily')
    expect((await taskNamed(page, 'Stretch'))?.kind).toBe('task')
  })

  test('the default stages are Not started, In progress and Completed', async ({ page }) => {
    await goto(page, 'Progress')
    for (const n of ['Not started', 'In progress', 'Completed']) await expect(page.getByText(n, { exact: true }).first()).toBeVisible()
  })
})

test('an empty, focused tag box offers the groups used most, the most used right above the box, and Enter does not take one by accident', async ({ page }) => {
  await open(page)
  await goto(page, 'List')
  await page.keyboard.press('n')
  await page.keyboard.type('Plan the term')
  await page.keyboard.press('Enter')
  const dialog = page.getByLabel('Task details')
  const add = dialog.getByLabel('Add tag')
  await add.focus()
  const list = dialog.locator('ul.glass-strong')
  await expect(list).toContainText('Often used')
  const options = list.getByRole('option')
  expect(await options.count()).toBeGreaterThan(1)
  // the most used group (by how many items carry it) is the lowest row, next to the box
  const most = await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('lilac-v1')!).state
    const n: Record<string, number> = {}
    for (const t of st.tasks) for (const f of t.folderIds) n[f] = (n[f] ?? 0) + 1
    const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]
    return st.folders.find((f: { id: string }) => f.id === top).name as string
  })
  await expect(options.first()).toContainText(most)
  const before = (await taskNamed(page, 'Plan the term'))!.folderIds.length
  await page.keyboard.press('Enter')
  expect((await taskNamed(page, 'Plan the term'))!.folderIds.length).toBe(before)
  // choosing one tags the item and puts the list away
  await options.first().click()
  await expect.poll(async () => (await taskNamed(page, 'Plan the term'))?.folderIds.length).toBe(before + 1)
  await expect(list).toHaveCount(0)
})

test.describe('duplicating a task', () => {
  test('Duplicate in the details makes a copy named "… 2", then "… 3"', async ({ page }) => {
    await open(page)
    await goto(page, 'List')
    await page.keyboard.press('n')
    await page.keyboard.type('Sweep floor')
    await page.keyboard.press('Enter')
    const dialog = page.getByLabel('Task details')
    await dialog.getByRole('button', { name: 'Duplicate' }).click()
    await expect.poll(async () => (await taskNamed(page, 'Sweep floor 2'))?.id).toBeTruthy()
    await page.getByLabel('Task details').getByRole('button', { name: 'Duplicate' }).click()
    await expect.poll(async () => (await taskNamed(page, 'Sweep floor 3'))?.id).toBeTruthy()
    expect((await taskNamed(page, 'Sweep floor'))?.id).toBeTruthy()
  })
})
