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
    const row = page.locator('[data-flip]').nth(2)
    const box = (await row.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down() // (a mouse press lifts the row a little: it is drawn bigger than it is laid out)
    // anything that re-draws the list: typing in the new-item box
    await page.getByLabel('Add a task', { exact: true }).first().focus()
    await page.keyboard.type('abc')
    await page.waitForTimeout(600)
    await page.mouse.move(5, 5) // (let go away from the row: no click)
    await page.mouse.up()
    await page.waitForTimeout(600)
    expect(await page.evaluate(() => (window as unknown as { __glides: number }).__glides)).toBe(0)
  })
})
