import { devices, expect, test } from '@playwright/test'

test('shows the forces in a haul, and follows what is entered', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Haul$/ }).last().click()
  await page.getByRole('button', { name: 'Loads', exact: true }).click()
  const panel = page.getByRole('complementary', { name: 'Loads' })
  await expect(panel).toContainText('190 kg hang in the system')
  const row = (name: string) => panel.getByRole('row').filter({ hasText: name })
  // 190 kg are 1.86 kN. The team holds less than a third of it, as friction helps, and needs more to raise it.
  await expect(row('Rope').last()).toContainText('1.9 kN')
  await expect(row('Rescuer, hauling').first()).toContainText('0.74 kN')
  await expect(row('Rescuer, hauling').last()).toContainText('0.56 kN')
  await expect(page.locator('.forces .pull')).toHaveCount(3)

  await page.locator('#figure [data-item="stretcher"]').click({ position: { x: 6, y: 60 } })
  await panel.getByLabel('Weight (kg)').fill('210')
  await panel.getByRole('button', { name: 'All loads' }).click()
  await expect(panel).toContainText('300 kg hang in the system')
  await expect(row('Rope').last()).toContainText('2.9 kN')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(panel).toContainText('190 kg hang in the system')

  // The view changes nothing in the drawing.
  await page.locator('#figure [data-item="stretcher"]').click({ position: { x: 6, y: 60 } })
  await page.locator('#figure').focus().catch(() => undefined)
  await page.keyboard.press('Delete')
  await page.getByRole('button', { name: 'Draw', exact: true }).click()
  await expect(page.locator('#figure [data-item="stretcher"]')).toHaveCount(1)
  await expect(page.locator('.forces')).toHaveCount(0)
})

test('pulls on a haul without moving it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Haul$/ }).last().click()
  await page.getByRole('button', { name: 'Loads', exact: true }).click()
  const panel = page.getByRole('complementary', { name: 'Loads' }), stretcher = page.locator('#figure [data-item="stretcher"]')
  const before = (await stretcher.boundingBox())!
  await panel.getByRole('button', { name: 'Rescuer, hauling 1' }).first().click()
  await panel.getByLabel('Pulls with (kN)').fill('1.5')
  await panel.getByRole('button', { name: 'All loads' }).click()
  await expect(panel.getByRole('status')).toContainText('pulls the load on along its path')
  expect(Math.abs((await stretcher.boundingBox())!.y - before.y)).toBeLessThan(15)
  // Letting go leaves it to the progress capture.
  await panel.getByRole('button', { name: 'capture' }).click()
  await expect(panel.getByRole('status')).toContainText('the progress capture holds it')
  await panel.getByRole('button', { name: 'Hold instead' }).click()
  await expect(panel.getByRole('status')).toHaveCount(0)
})

test.describe('on a phone', () => {
  const like: Partial<(typeof devices)[string]> = { ...devices['Pixel 7'] }
  delete like.defaultBrowserType
  test.use(like)
  test('opens the loads over the canvas', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Loads', exact: true }).tap()
    await expect(page.getByRole('banner').getByRole('button', { name: 'Undo' })).toBeInViewport({ ratio: 1 })
    await page.getByRole('navigation', { name: 'Panels' }).getByRole('button', { name: 'Loads' }).tap()
    await expect(page.getByRole('region', { name: 'Loads' })).toContainText('hang in the system')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  })
})
