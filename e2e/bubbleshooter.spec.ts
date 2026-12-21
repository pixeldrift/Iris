import { test, expect } from '@playwright/test'
import { goto, open } from './helpers'

test.setTimeout(90_000)
test('Gravity has a bubble shooter: drag to aim, let go to fire, drag back to cancel', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  await goto(page, 'Gravity')
  await page.getByRole('button', { name: 'Bubble Shoot' }).click()
  const game = page.getByRole('dialog', { name: 'Bubble Shoot' })
  await expect(game).toBeVisible()
  await game.getByRole('button', { name: 'Play', exact: true }).click()
  const cv = game.locator('canvas[aria-label^="Game board"]')
  const box = (await cv.boundingBox())!
  const cx = box.x + box.width / 2
  // a cancelled shot (let go on the launcher) fires nothing; a real one does, and the game keeps going
  const shoot = async (tx: number, ty: number) => {
    await page.mouse.move(cx, box.y + box.height * 0.88)
    await page.mouse.down()
    await page.mouse.move(tx, ty, { steps: 6 })
    await page.mouse.up()
  }
  await page.screenshot({ path: 'test-results/bubble-before.png' })
  await shoot(cx, box.y + box.height * 0.9)
  await shoot(cx - box.width * 0.3, box.y + box.height * 0.2)
  await page.waitForTimeout(1500)
  await shoot(cx + box.width * 0.2, box.y + box.height * 0.2)
  await page.waitForTimeout(1500)
  // keep playing: pops, drifting bubbles, the ceiling coming down and (maybe) game over must all run without errors
  for (let i = 0; i < 22; i++) {
    if (await game.getByText('Game over!').isVisible()) break
    await shoot(box.x + box.width * (0.25 + ((i * 37) % 50) / 100), box.y + box.height * 0.15)
    await page.waitForTimeout(750)
  }
  await page.screenshot({ path: 'test-results/bubble-after.png' })
  expect(errors).toEqual([])
  await page.keyboard.press('Escape')
  await expect(game).toHaveCount(0)
})

test('the best score is kept with the saved data and survives reopening the game', async ({ page }) => {
  await open(page)
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('lilac-v1')!)
    raw.state.settings.bubbleBest = 420
    localStorage.setItem('lilac-v1', JSON.stringify(raw))
  })
  await page.reload()
  await goto(page, 'Gravity')
  await page.getByRole('button', { name: 'Bubble Shoot' }).click()
  await expect(page.getByRole('dialog', { name: 'Bubble Shoot' }).getByText('420')).toBeVisible()
})

test('progress is kept: Continue returns to the saved level, and a break shows its message instead of Play', async ({ page }) => {
  await open(page)
  const setSettings = (patch: Record<string, unknown>) =>
    page.evaluate((p) => {
      const raw = JSON.parse(localStorage.getItem('lilac-v1')!)
      Object.assign(raw.state.settings, p)
      localStorage.setItem('lilac-v1', JSON.stringify(raw))
    }, patch)
  await setSettings({ bubbleProgress: { level: 4, score: 900 } })
  await page.reload()
  await goto(page, 'Gravity')
  await page.getByRole('button', { name: 'Bubble Shoot' }).click()
  const game = page.getByRole('dialog', { name: 'Bubble Shoot' })
  await game.getByRole('button', { name: 'Continue at level 4' }).click()
  await expect(game.getByRole('status').getByText('900').first()).toBeVisible()
  await game.getByRole('button', { name: 'Leave the game' }).click()
  // a break in force: the message, no way in
  await setSettings({ limitPlay: true, playGate: { usedMs: 0, lockUntil: Date.now() + 5 * 60_000, level: 1, lastLockAt: Date.now() } })
  await page.reload()
  await goto(page, 'Gravity')
  await page.getByRole('button', { name: 'Bubble Shoot' }).click()
  await expect(game.getByText(/fun little break/)).toBeVisible()
  await expect(game.getByRole('button', { name: 'Play', exact: true })).toHaveCount(0)
})

test('leaving partway through a level keeps the board: Continue brings back the same bubbles', async ({ page }) => {
  await open(page)
  await goto(page, 'Gravity')
  await page.getByRole('button', { name: 'Bubble Shoot' }).click()
  const game = page.getByRole('dialog', { name: 'Bubble Shoot' })
  await game.getByRole('button', { name: 'Play', exact: true }).click()
  const box = (await game.locator('canvas[aria-label^="Game board"]').boundingBox())!
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.9)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * (0.3 + i * 0.2), box.y + box.height * 0.2, { steps: 5 })
    await page.mouse.up()
    await page.waitForTimeout(1000)
  }
  const count = () => page.evaluate(() => JSON.parse(localStorage.getItem('lilac-v1')!).state.settings.bubbleProgress?.grid?.rows.flat().filter((v: unknown) => v !== null).length)
  await page.waitForTimeout(500)
  const before = await count()
  expect(before).toBeGreaterThan(0)
  await game.getByRole('button', { name: 'Leave the game' }).click()
  await page.reload()
  await goto(page, 'Gravity')
  await page.getByRole('button', { name: 'Bubble Shoot' }).click()
  await game.getByRole('button', { name: 'Continue at level 1' }).click()
  await page.waitForTimeout(1500)
  expect(await game.locator('[data-cell]').count()).toBe(before)
})
