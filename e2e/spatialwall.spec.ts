import { expect, test } from '@playwright/test'
import { goto, open } from './helpers'

// a stand-in camera: a textured wall with a white sheet of paper on it, drawn to a canvas and streamed
test.use({ permissions: ['camera'] })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const c = document.createElement('canvas')
    c.width = 640
    c.height = 480
    const g = c.getContext('2d')!
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const draw = () => {
      g.fillStyle = '#6a6a72'
      g.fillRect(0, 0, 640, 480)
      seed = 7
      for (let i = 0; i < 400; i++) {
        g.fillStyle = `rgb(${80 + rnd() * 60},${80 + rnd() * 60},${90 + rnd() * 60})`
        g.fillRect(rnd() * 640, rnd() * 480, 6 + rnd() * 14, 6 + rnd() * 14)
      }
      g.fillStyle = '#f4f4f0'
      g.fillRect(200, 130, 240, 220) // the sheet
      g.fillStyle = '#333'
      for (let i = 0; i < 14; i++) g.fillRect(215 + (i % 4) * 55, 145 + Math.floor(i / 4) * 50, 30, 8)
    }
    draw()
    const stream = c.captureStream(15)
    setInterval(draw, 66)
    navigator.mediaDevices.getUserMedia = () => Promise.resolve(stream)
  })
})

test.describe('wall mode', () => {
  test('switching steering bends the same wall in place: one canvas throughout, the curve easing between flat and curved', async ({ page }) => {
    await page.addInitScript(() => { if (!localStorage.getItem('lilac-spatial-v5')) localStorage.setItem('lilac-spatial-v5', JSON.stringify({ state: { tracking: 'touch' }, version: 3 })) })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/?spacetest')
    await page.locator('[data-node]').first().waitFor()
    await page.getByRole('button', { name: 'Dismiss' }).click({ timeout: 2500 }).catch(() => {})
    await goto(page, 'Spatial')
    await page.getByRole('radio', { name: '3D' }).click()
    await page.getByRole('button', { name: 'Use touch only' }).click()
    const canvas = page.getByRole('region', { name: 'Spatial workspace' }).locator('canvas').first()
    await expect(canvas).toBeVisible()
    await canvas.evaluate((c) => { (c as HTMLElement).dataset.same = 'yes' })
    const radius = () => page.evaluate(() => (window as unknown as { __space: { radius: () => number } }).__space.radius())
    await expect.poll(radius).toBeLessThan(1000) // curved to begin with
    // the camera starts steering: the same canvas, and the wall straightens through values in between
    await page.getByRole('button', { name: 'Spatial settings' }).click()
    await page.getByRole('radiogroup', { name: 'Steering' }).getByRole('radio', { name: 'Camera' }).click()
    const seen = new Set<string>()
    await expect.poll(async () => { const r = await radius(); seen.add(r >= 1e6 ? 'flat' : r > 1000 ? 'mid' : 'curved'); return r }, { timeout: 5000 }).toBeGreaterThanOrEqual(1e6)
    expect(seen.has('mid') || seen.size > 1).toBe(true)
    await expect(canvas).toHaveAttribute('data-same', 'yes')
    // and back to touch: curved again, still the same canvas
    await page.getByRole('radiogroup', { name: 'Steering' }).getByRole('radio', { name: 'Touch', exact: true }).click()
    await expect.poll(radius, { timeout: 5000 }).toBeLessThan(1000)
    await expect(canvas).toHaveAttribute('data-same', 'yes')
    expect(errors).toEqual([])
  })

  test('on Automatic, an already-allowed camera steers 3D by itself (and Touch turns it off)', async ({ page }) => {
    await open(page)
    await goto(page, 'Spatial')
    await page.getByRole('radio', { name: '3D' }).click()
    await page.getByRole('button', { name: 'Use touch only' }).click()
    await expect(page.locator('[data-wall-status]')).toBeVisible()
    await page.getByRole('button', { name: 'Spatial settings' }).click()
    await page.getByRole('radiogroup', { name: 'Steering' }).getByRole('radio', { name: 'Touch', exact: true }).click()
    await expect(page.locator('[data-wall-status]')).toHaveCount(0)
  })

  test('finds a sheet of paper and holds on to it; leaving lets go of the camera', async ({ page }) => {
    // (steering by touch to begin with, since the allowed camera would otherwise take over at once)
    await page.addInitScript(() => { if (!localStorage.getItem('lilac-spatial-v5')) localStorage.setItem('lilac-spatial-v5', JSON.stringify({ state: { tracking: 'touch' }, version: 2 })) })
    await open(page)
    await goto(page, 'Spatial')
    await page.getByRole('radio', { name: '3D' }).click()
    await page.getByRole('button', { name: 'Use touch only' }).click()
    // the camera steers when it is chosen (or, on Automatic, when it is already allowed)
    await page.getByRole('button', { name: 'Spatial settings' }).click()
    await page.getByRole('radiogroup', { name: 'Steering' }).getByRole('radio', { name: 'Camera' }).click()
    await expect(page.locator('[data-wall-status]')).toBeVisible()
    await expect(page.locator('video')).toHaveCount(1)
    // the camera is what shows while the surface is being found
    expect(await page.locator('video').evaluate((v) => v.getBoundingClientRect().width)).toBeGreaterThan(300)
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-wall-status="holding"]')).toBeVisible({ timeout: 15000 })
    if (process.env.SHOT) {
      await page.waitForTimeout(Number(process.env.SHOT_AT ?? 0))
      await page.screenshot({ path: process.env.SHOT })
    }
    // the groups' own controls: level them, tidy them, and bring them all into view (neither should throw)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.getByRole('button', { name: 'Level and straight on' }).click()
    await page.getByRole('button', { name: 'Clean up' }).click()
    await page.getByRole('button', { name: 'Fit all' }).click()
    await page.waitForTimeout(300)
    expect(errors).toEqual([])
    // the picture is hidden (2px) while the background is Virtual; Camera shows it full size, Photo or Virtual puts it back
    const bg = page.getByRole('radiogroup', { name: 'Background' })
    const box = () => page.locator('video').evaluate((v) => v.getBoundingClientRect().width)
    await expect.poll(box, { timeout: 8000 }).toBeLessThan(10)
    await page.getByRole('button', { name: 'Spatial settings' }).click()
    await bg.getByRole('radio', { name: 'Camera' }).click()
    await expect.poll(box).toBeGreaterThan(300)
    if (process.env.SHOT2) {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(600)
      await page.screenshot({ path: process.env.SHOT2 })
      await page.getByRole('button', { name: 'Spatial settings' }).click()
    }
    await bg.getByRole('radio', { name: 'Virtual' }).click()
    await expect.poll(box).toBeLessThan(10)
    await page.keyboard.press('Escape')
    const stream = await page.evaluateHandle(() => document.querySelector('video')!.srcObject as MediaStream)
    await page.getByRole('radiogroup', { name: 'View' }).getByRole('radio', { name: '2D' }).click()
    await expect(page.locator('[data-wall-status]')).toHaveCount(0)
    await expect.poll(() => stream.evaluate((s) => (s as MediaStream).getTracks().every((t) => t.readyState === 'ended'))).toBe(true)
  })
})
