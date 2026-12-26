import { expect, test, type Page } from '@playwright/test'

// The window changes between the full and the compact layout while the app is in use.
const WIDE = { width: 1200, height: 800 }, TABLET = { width: 820, height: 800 }, NARROW = { width: 480, height: 800 }
const start = async (page: Page) => {
  await page.setViewportSize(WIDE)
  await page.goto('/')
  await expect(page.getByText('Saved on this device')).toBeAttached()
}
const compact = (page: Page) => page.getByRole('navigation', { name: 'Panels' })
/** Whether all of the figure is in the canvas. */
const whole = (page: Page) => page.evaluate(() => {
  const room = document.querySelector('#figure')!.getBoundingClientRect()
  return [...document.querySelectorAll('#figure [data-item]')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= room.left - 1 && r.right <= room.right + 1 && r.top >= room.top - 1 && r.bottom <= room.bottom + 1 })
})

test('the figure stays in view at every width, also beside an open panel', async ({ page }) => {
  await start(page)
  for (const width of [1000, 901, 900, 700, 599, 380, 700, 1200]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(compact(page)).toHaveCount(width > 900 ? 0 : 1)
    await expect.poll(() => whole(page), `at ${width}`).toBe(true)
  }
  await page.setViewportSize(TABLET)
  await page.getByRole('button', { name: 'Details' }).click()
  const panel = (await page.getByRole('region', { name: 'Details' }).boundingBox())!, canvas = (await page.locator('#figure').boundingBox())!
  expect(canvas.x + canvas.width).toBeLessThanOrEqual(panel.x + 1)
  await expect.poll(() => whole(page)).toBe(true)
})

test('a view the user chose keeps its middle and its zoom', async ({ page }) => {
  await start(page)
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).click()
  const zoom = await page.locator('.zoom output').textContent()
  const off = () => page.evaluate(() => {
    const room = document.querySelector('#figure')!.getBoundingClientRect(), e = document.querySelector('#figure [data-kind="pulley-capture"]')!.getBoundingClientRect()
    return [e.x - room.x - room.width / 2, e.y - room.y - room.height / 2].map(Math.round)
  })
  const [x, y] = await off()
  await page.setViewportSize(NARROW)
  await expect(compact(page)).toBeVisible()
  await expect(page.locator('.zoom output')).toHaveText(zoom!)
  await expect.poll(async () => { const [a, b] = await off(); return Math.abs(a - x) < 3 && Math.abs(b - y) < 3 }).toBe(true)
})

test('a rope half drawn and a selection survive the change of layout', async ({ page }) => {
  await start(page)
  await page.keyboard.press('r')
  const b = (await page.locator('#figure').boundingBox())!
  await page.mouse.click(b.x + 60, b.y + 120)
  await page.mouse.click(b.x + 160, b.y + 140)
  await page.setViewportSize(TABLET)
  await expect(compact(page)).toBeVisible()
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.locator('[data-handle="node"]')).toHaveCount(2)
  await page.setViewportSize(WIDE)
  await expect(page.getByRole('complementary', { name: 'Properties' }).getByRole('heading', { name: 'Rope' })).toBeVisible()
})

test('a document fits every width and keeps its place, and its panel can be read', async ({ page }) => {
  await start(page)
  await page.goto('/#example=example-handbook')
  const desk = page.locator('.doc-desk'), papers = page.locator('.doc-desk .paper')
  await expect(papers.nth(4)).toBeAttached()
  await papers.nth(3).evaluate((e) => e.scrollIntoView())
  /** The page at the middle of the desk. */
  const at = () => desk.evaluate((d) => { const m = d.getBoundingClientRect().top + 150; return [...d.querySelectorAll('.paper')].findIndex((p) => { const r = p.getBoundingClientRect(); return r.top <= m && r.bottom > m }) })
  await expect.poll(at).toBe(3)
  for (const size of [TABLET, NARROW, WIDE]) {
    await page.setViewportSize(size)
    // Both at once: the desk has its new width only when the layout has changed.
    await expect.poll(() => desk.evaluate((d) => d.getBoundingClientRect().width - d.querySelector('.paper')!.getBoundingClientRect().width), `page fits at ${size.width}`).toBeGreaterThanOrEqual(0)
    await expect.poll(at, `at ${size.width}`).toBe(3)
  }
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await page.setViewportSize(TABLET)
  await page.getByRole('button', { name: 'Document', exact: true }).click()
  const field = page.getByLabel('Author or team')
  await expect.poll(async () => (await field.boundingBox())!.height).toBeGreaterThan(28)
  const squashed = await page.locator('.drawer .doc-panel > *').evaluateAll((all) => all.filter((e) => e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible').length)
  expect(squashed).toBe(0)
})

test('on a small screen the sheet comes before its options', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Sheet', exact: true }).click()
  await expect(page.getByLabel('Author or team')).toBeVisible()
  await page.setViewportSize(TABLET)
  await expect(page.getByLabel('Author or team')).toBeHidden()
  await expect(page.locator('.paper').first()).toBeInViewport({ ratio: 0.3 })
  await page.getByText('Author, notes and layout').click()
  await expect(page.getByLabel('Author or team')).toBeVisible()
})
