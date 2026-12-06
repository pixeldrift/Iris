import { expect, test } from '@playwright/test'
import { goto, open } from './helpers'

test.use({ viewport: { width: 1300, height: 900 } })

test('a row let go in the slot it came from stays put: no flying off, and the sort is left alone', async ({ page }) => {
  await open(page)
  await goto(page, 'List')
  const rows = page.locator('[data-card-id]')
  await rows.nth(3).waitFor()
  const before = await rows.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.cardId))
  const sortBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('lilac-v1')!).state.settings.sortKey)
  const b = (await rows.nth(2).boundingBox())!
  await page.mouse.move(b.x + 120, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + 120, b.y + b.height / 2 + 8, { steps: 3 })
  await page.mouse.move(b.x + 124, b.y + b.height / 2 + 2, { steps: 3 })
  await page.mouse.up()
  // while it settles, nothing carried is ever far from the list
  let worst = 0
  for (let i = 0; i < 20; i++) {
    worst = Math.max(worst, await page.evaluate(() => Math.max(0, ...[...document.body.children].filter((e) => (e as HTMLElement).style.position === 'fixed').map((e) => e.getBoundingClientRect().top))))
    await page.waitForTimeout(40)
  }
  expect(worst).toBeLessThan(900)
  expect(await rows.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.cardId))).toEqual(before)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lilac-v1')!).state.settings.sortKey)).toBe(sortBefore)
})

test('every row has a handle to drag it by, and in a priority sort dropping a row sets its importance', async ({ page }) => {
  await open(page)
  await goto(page, 'List')
  const rows = page.locator('[data-card-id]')
  await rows.nth(4).waitFor()
  expect(await page.locator('[data-card-id] [data-grip]').count()).toBeGreaterThan(3)
  const ids = () => rows.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.cardId!))
  const importanceOf = (id: string) => page.evaluate((i) => JSON.parse(localStorage.getItem('lilac-v1')!).state.tasks.find((t: { id: string }) => t.id === i).importance as number, id)
  const before = await ids()
  const moving = before[4]
  const top = await importanceOf(before[0])
  const grip = page.locator(`[data-card-id="${moving}"] [data-grip]`)
  const g = (await grip.boundingBox())!
  const first = (await rows.nth(0).boundingBox())!
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2)
  await page.mouse.down()
  await page.mouse.move(g.x + g.width / 2, g.y - 12, { steps: 3 })
  await page.mouse.move(g.x + g.width / 2, first.y + 4, { steps: 10 })
  await page.mouse.up()
  await expect.poll(async () => (await ids())[0]).toBe(moving) // it sorts first now
  expect(await importanceOf(moving)).toBeGreaterThanOrEqual(top - 1e-9) // by being as important as the one it went above, which kept its value
  expect(await importanceOf(before[0])).toBeCloseTo(top, 6)
  await expect(page.getByText(/Importance is now \d+%/)).toBeVisible()
})

test('sorted by size, dropping a row among others gives it their size', async ({ page }) => {
  await open(page)
  await goto(page, 'List')
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('lilac-v1')!)
    const ts = raw.state.tasks as { size?: string | null }[]
    ts.forEach((t, i) => (t.size = i < 3 ? 'big' : 'quick'))
    raw.state.settings.sortKey = 'size'
    raw.state.settings.sortDesc = false
    localStorage.setItem('lilac-v1', JSON.stringify(raw))
  })
  await page.reload()
  const rows = page.locator('[data-card-id]')
  await rows.nth(4).waitFor()
  const ids = () => rows.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.cardId!))
  const sizeOf = (id: string) => page.evaluate((i) => JSON.parse(localStorage.getItem('lilac-v1')!).state.tasks.find((t: { id: string }) => t.id === i).size as string, id)
  const before = await ids()
  // the first quick one that is on screen (the bigs come first)
  let moving = ''
  for (const id of before) {
    if ((await sizeOf(id)) !== 'quick') continue
    const bb = await page.locator(`[data-card-id="${id}"]`).boundingBox()
    if (bb && bb.y > 0 && bb.y + bb.height < 880) {
      moving = id
      break
    }
  }
  expect(moving).not.toBe('')
  expect(await sizeOf(moving)).toBe('quick')
  const g = (await page.locator(`[data-card-id="${moving}"] [data-grip]`).boundingBox())!
  const first = (await rows.nth(1).boundingBox())!
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2)
  await page.mouse.down()
  await page.mouse.move(g.x + g.width / 2, g.y - 12, { steps: 3 })
  await page.mouse.move(g.x + g.width / 2, first.y + 4, { steps: 12 })
  await page.mouse.up()
  await expect.poll(() => sizeOf(moving)).toBe('big')
  await expect(page.getByText('Size is now big.')).toBeVisible()
})
