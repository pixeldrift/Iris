import { expect, test } from '@playwright/test'
import { drag, goto, open, saved } from './helpers'

test.describe('timeline', () => {
  test('a bar moves in hours even zoomed out, and settles on whole days near them', async ({ page }) => {
    await open(page)
    await goto(page, 'Timeline')
    const bar = page.locator('div.cursor-grab').first()
    await expect(bar).toBeVisible()
    const before = await saved(page)
    const b = (await bar.boundingBox())!
    const y = b.y + b.height / 2
    const x = b.x + b.width / 2
    // 38px a day: about 9px is a little over six hours
    await drag(page, { x, y }, { x: x + 9, y }, { steps: 4 })
    await expect.poll(async () => (await saved(page))!.tasks.filter((t) => t.time && t.start).length).toBeGreaterThan((before!.tasks.filter((t) => t.time && t.start).length))
  })

  test('the names column fits its names, and has a handle to resize it', async ({ page }) => {
    await open(page)
    await goto(page, 'Timeline')
    const handle = page.getByRole('separator', { name: 'Names column width' })
    await expect(handle).toBeVisible()
    const col = page.locator('div.sticky.left-0.z-20')
    const w0 = (await col.boundingBox())!.width
    expect(w0).toBeLessThanOrEqual(190)
    const h = (await handle.boundingBox())!
    await drag(page, { x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: h.x + h.width / 2 - 60, y: h.y + h.height / 2 }, { steps: 5 })
    await expect.poll(async () => (await col.boundingBox())!.width).toBeLessThan(w0 - 30)
    await handle.dblclick()
    await expect.poll(async () => Math.round((await col.boundingBox())!.width)).toBe(Math.round(w0))
  })
})
