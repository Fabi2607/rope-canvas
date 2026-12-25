import { devices, expect, test, type Page } from '@playwright/test'

const manual = (page: Page) => page.getByRole('dialog', { name: 'User manual' })
const chapter = (page: Page, name: string) => manual(page).getByRole('region', { name, exact: true })
async function start(page: Page, hash = '') {
  await page.goto(`/${hash}`)
  await expect(page.getByText('Saved on this device')).toBeAttached()
}

test('the manual opens from the bar and by its key, and leads to its chapters', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await start(page)
  await page.getByRole('button', { name: 'User manual' }).click()
  await expect(chapter(page, 'First steps')).toBeInViewport()
  await manual(page).getByRole('navigation', { name: 'Chapters' }).getByRole('link', { name: 'Simulation' }).click()
  await expect(chapter(page, 'Simulation').getByRole('heading', { level: 2 })).toBeInViewport()
  await expect(chapter(page, 'Simulation').locator('.forces text').first()).toHaveText(/kN/)
  expect(new URL(page.url()).hash).toBe('#manual=simulation')
  // Closed, it leaves no trace in the address.
  await page.keyboard.press('Escape')
  await expect(manual(page)).toBeHidden()
  await expect.poll(() => new URL(page.url()).hash).toBe('')
  await page.keyboard.press('?')
  await expect(manual(page)).toBeVisible()
  await manual(page).getByRole('button', { name: 'Close' }).click()
  // In a text field it is just a character.
  await page.getByRole('textbox', { name: 'Design title' }).fill('')
  await page.keyboard.press('?')
  await expect(page.getByRole('textbox', { name: 'Design title' })).toHaveValue('?')
  await expect(manual(page)).toBeHidden()
  expect(errors).toEqual([])
})

test('the list of chapters follows the text', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'User manual' }).click()
  const text = manual(page).getByRole('region', { name: 'Manual text' }), current = manual(page).locator('nav [aria-current]')
  const at = () => text.evaluate((e) => e.scrollTop)
  await text.hover()
  // Down to where Ropes begins, a little at a time. The text stays where it was scrolled to.
  const top = await text.evaluate((e) => document.getElementById('manual-ropes')!.getBoundingClientRect().top - e.getBoundingClientRect().top)
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, top / 4)
  await expect(current).toHaveText('Ropes')
  await expect.poll(at).toBeGreaterThan(top - 5)
  expect(await at()).toBeLessThan(top + 5)
  expect(new URL(page.url()).hash).toBe('#manual=ropes')
  await page.mouse.wheel(0, 99999)
  await expect(current).toHaveText('Keys')
  await page.mouse.wheel(0, -99999)
  await expect(current).toHaveText('First steps')
  // A chapter that is picked stays picked, also near the end, where it cannot reach the top.
  await manual(page).getByRole('link', { name: 'On a phone or tablet' }).click()
  await page.waitForTimeout(200)
  await expect(current).toHaveText('On a phone or tablet')
})

test('a link opens the manual at a chapter, over an example as over own work', async ({ page }) => {
  await start(page, '#manual=ropes')
  await expect(chapter(page, 'Ropes').getByRole('heading', { level: 2 })).toBeInViewport()
  // An example's link shows the example instead.
  await page.evaluate(() => { location.hash = '#example=drop-loop' })
  await expect(page.getByText('Example, view only')).toBeVisible()
  await expect(manual(page)).toBeHidden()
  await page.getByRole('button', { name: 'User manual' }).click()
  await expect.poll(() => new URL(page.url()).hash).toBe('#manual')
  await manual(page).getByRole('button', { name: 'Close' }).click()
  await expect.poll(() => new URL(page.url()).hash).toBe('#example=drop-loop')
})

test('opens while a document is edited', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'Documents' }).click()
  await page.getByRole('button', { name: 'New notice' }).click()
  await page.getByRole('button', { name: 'User manual' }).click()
  await expect(chapter(page, 'First steps')).toBeInViewport()
})

test('works without a network', async ({ page, context }) => {
  await start(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'User manual' }).click()
  await expect(chapter(page, 'First steps')).toBeInViewport()
})

test.describe('on a phone', () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7']
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch })
  test('opens from the menu, and nothing is wider than the screen', async ({ page }) => {
    await start(page)
    await page.locator('.topbar .menu summary').click()
    await page.getByRole('button', { name: 'User manual' }).click()
    await manual(page).getByLabel('Chapter', { exact: true }).selectOption('Keys')
    await expect(chapter(page, 'Keys').getByRole('heading', { level: 2 })).toBeInViewport()
    const [inside, room] = await manual(page).locator('.dialog-body').evaluate((e) => [e.scrollWidth, e.clientWidth])
    expect(inside).toBeLessThanOrEqual(room)
  })
})
