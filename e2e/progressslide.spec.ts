import { expect, test } from '@playwright/test'
import { goto, open, taskNamed } from './helpers'

test.describe('the thin progress bar is a mini slider, on purpose only', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
    await goto(page, 'List')
    await page.keyboard.press('n')
    await page.keyboard.type('Write report')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
  })

  test('a drag along the bar dials it; across the bar, or a plain tap, does not', async ({ page }) => {
    const bar = page.locator('[data-card-id]').filter({ hasText: 'Write report' }).first().locator('[data-progress-grab]')
    await expect(bar).toHaveCount(1) // (a bar is there even at 0%)
    await bar.scrollIntoViewIfNeeded()
    const box = (await bar.boundingBox())!
    const y = box.y + box.height / 2
    // across the bar (up and down) starting on it: nothing changes
    await page.mouse.move(box.x + box.width / 2, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 2, y + 30, { steps: 6 })
    await page.mouse.up()
    expect((await taskNamed(page, 'Write report'))?.progress ?? 0).toBe(0)
    // along it
    await page.mouse.move(box.x + 4, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.6, y + 1, { steps: 10 })
    await page.mouse.up()
    await expect.poll(async () => (await taskNamed(page, 'Write report'))?.progress ?? 0).toBeGreaterThan(40)
  })

  test('an item count moves in whole items, shown as a rounded percent', async ({ page }) => {
    await page.locator('[data-lift-id^="task:"]').filter({ hasText: 'Write report' }).first().click()
    const dialog = page.getByLabel('Task details')
    const count = dialog.getByRole('button', { name: /^Count/ })
    if (!(await count.isVisible())) await dialog.getByRole('button', { name: /^Progress/ }).click()
    await count.click()
    const pad = page.getByRole('group', { name: 'Total items keypad' })
    await pad.getByRole('button', { name: '3', exact: true }).click()
    await pad.getByRole('button', { name: 'Ok' }).click()
    await expect.poll(async () => (await taskNamed(page, 'Write report'))?.tally?.total).toBe(3)
    await page.keyboard.press('Escape')
    const bar = page.locator('[data-card-id]').filter({ hasText: 'Write report' }).first().locator('[data-progress-grab]')
    await bar.scrollIntoViewIfNeeded()
    const box = (await bar.boundingBox())!
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + 2, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.7, y, { steps: 10 })
    await page.mouse.up()
    await expect.poll(async () => (await taskNamed(page, 'Write report'))?.tally?.done).toBe(2)
    expect((await taskNamed(page, 'Write report'))?.progress).toBe(67)
  })

  test('a finger: the strip is a fingertip tall; resting then dragging dials it, and the row is not swiped', async ({ page }) => {
    const bar = page.locator('[data-card-id]').filter({ hasText: 'Write report' }).first().locator('[data-progress-grab]')
    await bar.scrollIntoViewIfNeeded()
    const box = (await bar.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(16)
    const y = box.y + box.height / 2
    const fire = (type: string, x: number) =>
      page.evaluate(([t, px, py]) => {
        const target = t === 'pointerdown' ? document.elementFromPoint(px as number, py as number)! : window
        target.dispatchEvent(new PointerEvent(t as string, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, clientX: px as number, clientY: py as number }))
      }, [type, x, y] as const)
    // moving at once (a swipe or a scroll) does not touch the progress
    await fire('pointerdown', box.x + 4)
    await fire('pointermove', box.x + box.width * 0.5)
    await fire('pointerup', box.x + box.width * 0.5)
    expect((await taskNamed(page, 'Write report'))?.progress ?? 0).toBe(0)
    // resting first, then dragging along the bar
    await fire('pointerdown', box.x + 4)
    await page.waitForTimeout(450)
    await fire('pointermove', box.x + box.width * 0.3)
    await fire('pointermove', box.x + box.width * 0.6)
    expect(await page.locator('[data-card-id]').filter({ hasText: 'Write report' }).first().locator('[data-phase="drag"]').count()).toBe(0)
    await fire('pointerup', box.x + box.width * 0.6)
    await expect.poll(async () => (await taskNamed(page, 'Write report'))?.progress ?? 0).toBeGreaterThan(40)
  })
})

test('sliding a card on the Progress board keeps it in its column until the finger lifts', async ({ page }) => {
  await open(page)
  await goto(page, 'List')
  await page.keyboard.press('n')
  await page.keyboard.type('Write report')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await goto(page, 'Progress')
  const stage = (id: string) => page.locator(`[data-stage="${id}"]`).filter({ hasText: 'Write report' })
  const card = page.locator('[data-card-id]').filter({ hasText: 'Write report' }).first()
  await expect(page.locator('[data-stage]').filter({ hasText: 'Write report' })).toHaveCount(1)
  const first = await page.locator('[data-stage]').filter({ hasText: 'Write report' }).getAttribute('data-stage')
  const bar = card.locator('[data-progress-grab]')
  await bar.scrollIntoViewIfNeeded()
  const box = (await bar.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + 4, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 2, y + 1, { steps: 12 })
  await expect.poll(async () => (await taskNamed(page, 'Write report'))?.progress ?? 0).toBeGreaterThan(80)
  await expect(stage(first!)).toHaveCount(1) // (still where it was while the finger is down)
  await page.mouse.up()
  await expect(stage(first!)).toHaveCount(0) // and on release it moves
})
