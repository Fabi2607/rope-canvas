import { expect, test } from '@playwright/test'

test('the picture of a step follows the drawing', async ({ page }) => {
  await page.goto('/')
  const picture = page.getByRole('navigation', { name: 'Method steps' }).locator('.step[aria-current] img')
  await expect(picture).toHaveCount(1)
  const drawn = () => picture.evaluate((i: HTMLImageElement) => (i.complete && i.naturalWidth > 0 ? i.src : ''))
  await expect.poll(drawn).not.toBe('')
  const before = await drawn(), items = page.locator('.hits [data-item]'), count = await items.count()
  await page.getByRole('button', { name: 'Bolt hanger', exact: true }).press('Enter')
  await expect(items).toHaveCount(count + 1)
  await expect.poll(drawn).not.toBe(before)
  await expect.poll(drawn).not.toBe('')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(drawn).toBe(before)
})
