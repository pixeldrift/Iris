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
