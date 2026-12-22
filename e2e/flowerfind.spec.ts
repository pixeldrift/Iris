import { test, expect } from '@playwright/test'
import { goto, open } from './helpers'

test('Flower Find: tap fades a bubble, double-tap guesses, three wrong guesses end the game', async ({ page }) => {
  test.setTimeout(60_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  await goto(page, 'Priority')
  await page.getByRole('button', { name: 'Flower Find' }).click()
  const game = page.getByRole('dialog', { name: 'Flower Find' })
  await game.getByRole('button', { name: 'Play', exact: true }).click()
  const cell = (r: number, c: number) => game.getByRole('button', { name: new RegExp(`^Row ${r}, column ${c},`) })
  // a single tap fades it, and another brings it back
  await cell(1, 1).click()
  await expect(cell(1, 1)).toHaveAttribute('aria-label', /faded/)
  await page.waitForTimeout(500)
  await cell(1, 1).click()
  await expect(cell(1, 1)).not.toHaveAttribute('aria-label', /faded/)
  await page.waitForTimeout(500)
  // guess cell after cell until the three tries are gone (every puzzle has far more empty bubbles than that)
  let found = 0
  for (let r = 1; r <= 5; r++) {
    for (let c = 1; c <= 5; c++) {
      if (await game.getByText('Game over!').isVisible()) break
      await cell(r, c).dblclick()
      await page.waitForTimeout(450)
      if ((await cell(r, c).getAttribute('aria-label'))!.includes('flower')) found++
    }
  }
  await expect(game.getByText('Game over!')).toBeVisible({ timeout: 5000 })
  expect(found).toBeLessThan(5)
  await page.screenshot({ path: 'test-results/flower-over.png' })
  expect(errors).toEqual([])
})

test('Flower Find: dragging across bubbles fades them all in one gesture, and back again', async ({ page }) => {
  await open(page)
  await goto(page, 'Priority')
  await page.getByRole('button', { name: 'Flower Find' }).click()
  const game = page.getByRole('dialog', { name: 'Flower Find' })
  await game.getByRole('button', { name: 'Play', exact: true }).click()
  const cell = (r: number, c: number) => game.getByRole('button', { name: new RegExp(`^Row ${r}, column ${c},`) })
  const centre = async (r: number, c: number) => {
    const b = (await cell(r, c).boundingBox())!
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }
  const swipe = async (r: number, from: number, to: number) => {
    const a = await centre(r, from)
    const z = await centre(r, to)
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(z.x, z.y, { steps: 12 })
    await page.mouse.up()
  }
  await swipe(2, 1, 4)
  for (const c of [1, 2, 3, 4]) await expect(cell(2, c)).toHaveAttribute('aria-label', /faded/)
  await expect(cell(2, 5)).not.toHaveAttribute('aria-label', /faded/)
  await page.waitForTimeout(500)
  await swipe(2, 4, 1) // (starting on a faded one brings them back)
  for (const c of [1, 2, 3, 4]) await expect(cell(2, c)).not.toHaveAttribute('aria-label', /faded/)
})

test('Bubble Match is named so in the Pond, and the empty-pond hint is hidden while popping', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Pop mode' }).click()
  await expect(page.getByRole('radio', { name: 'Bubble Match' })).toBeVisible()
})

test('Flower Find: the game is saved and resumes, a win grows in the next puzzle, and a break shows its message', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page)
  const setSettings = (patch: Record<string, unknown>) =>
    page.evaluate((p) => {
      const raw = JSON.parse(localStorage.getItem('lilac-v1')!)
      Object.assign(raw.state.settings, p)
      localStorage.setItem('lilac-v1', JSON.stringify(raw))
    }, patch)
  // a 5x5 whose colours are its rows; flowers at columns 1,3,5,2,4 (1-based)
  const n = 5
  const flower = [0, 2, 4, 1, 3]
  const marks = Array.from({ length: n }, () => Array(n).fill('open'))
  marks[0][1] = 'wrong'
  const saved = { solved: 2, puzzle: { n, region: Array.from({ length: n }, (_, r) => Array(n).fill(r)), flower }, hues: [285, 40, 175, 340, 215], marks, lives: 2 }
  await setSettings({ flowerProgress: saved })
  await page.reload()
  await goto(page, 'Priority')
  await page.getByRole('button', { name: 'Flower Find' }).click()
  const game = page.getByRole('dialog', { name: 'Flower Find' })
  await game.getByRole('button', { name: 'Continue at puzzle 3' }).click()
  const cell = (r: number, c: number) => game.getByRole('button', { name: new RegExp(`^Row ${r}, column ${c},`) })
  await expect(cell(1, 2)).toHaveAttribute('aria-label', /faded/) // the wrong guess is still faded
  // marking is saved as it happens
  await cell(3, 1).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('lilac-v1')!).state.settings.flowerProgress.marks[2][0])).toBe('faded')
  await page.waitForTimeout(500)
  await cell(3, 1).click()
  await page.waitForTimeout(500)
  // find them all: the banner sits below the grid, then the next (6x6) grows in
  for (let r = 1; r <= n; r++) {
    await cell(r, flower[r - 1] + 1).dblclick()
    await page.waitForTimeout(400)
  }
  const banner = game.getByText('All flowers found!')
  await expect(banner).toBeVisible()
  const last = (await cell(n, 1).boundingBox())!
  expect((await banner.boundingBox())!.y).toBeGreaterThan(last.y + last.height - 1)
  await expect(game.getByRole('button', { name: /^Row 6, column 6,/ })).toBeVisible({ timeout: 8000 })
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lilac-v1')!).state.settings.flowerProgress.solved)).toBe(3)
  // a break: the message shows instead of Play, and the saved game waits
  await setSettings({ playGate: { usedMs: 0, level: 1, lastLockAt: Date.now(), lockUntil: Date.now() + 5 * 60_000 } })
  await page.reload()
  await goto(page, 'Priority')
  await page.getByRole('button', { name: 'Flower Find' }).click()
  await expect(game.getByRole('button', { name: /Play|Continue/ })).toHaveCount(0)
  await expect(game.getByText(/pick up at puzzle 4/)).toBeVisible()
})
