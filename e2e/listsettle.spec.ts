import { expect, test } from '@playwright/test'
import { goto, open } from './helpers'

// A list that is not being reordered must stay perfectly still: a row drawn slightly off (pressed under the pointer, still rising in)
// is not a row that moved, and must not glide back as if the layout were still settling.
test.describe('the list holds still', () => {
  test.use({ viewport: { width: 1200, height: 900 } })

  test('re-drawing the list while a row is pressed starts no glide', async ({ page }) => {
    await open(page)
    await goto(page, 'List')
    await page.waitForTimeout(1500)
    await page.evaluate(() => {
      const w = window as unknown as { __glides: number }
      w.__glides = 0
      const orig = Element.prototype.animate
      Element.prototype.animate = function (this: Element, ...a: Parameters<Element['animate']>) {
        // (a glide is a transform from an offset back to none, on one of the list's task rows)
        if (this.getAttribute('data-lift-id')?.startsWith('task:') && /translate\(/.test(JSON.stringify(a[0]))) w.__glides++
        return orig.apply(this, a)
      }
    })
    // open a task's details (the list narrows to make room: rows legitimately slide), and let that finish
    await page.locator('[data-lift-id^="task:"]').first().click()
    const notes = page.getByLabel('Task details').locator('textarea').first()
    await notes.waitFor()
    await page.waitForTimeout(1500)
    await page.evaluate(() => ((window as unknown as { __glides: number }).__glides = 0))
    const nudge = (px: number) => page.locator('[data-lift-id^="task:"]').first().evaluate((el, v) => ((el as HTMLElement).style.marginTop = `${v}px`), px)
    await notes.focus()
    // the layout settles by a pixel or two (the rows below the first move down 2px): rows just take their place, no wobble
    await nudge(2)
    await page.keyboard.type('a') // saves to the task, which re-draws the list
    await page.waitForTimeout(800)
    expect(await page.evaluate(() => (window as unknown as { __glides: number }).__glides)).toBe(0)
    // but a real move (a line opening up) still slides the rows out of the way
    await nudge(14)
    await page.keyboard.type('b')
    await page.waitForTimeout(800)
    expect(await page.evaluate(() => (window as unknown as { __glides: number }).__glides)).toBeGreaterThan(3)
  })
})
