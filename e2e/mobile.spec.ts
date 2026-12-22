import { devices, expect, test, type Page } from '@playwright/test'

// The app on phones: one panel at a time, and fingers instead of a mouse.
// A phone's screen, touch and user agent, in the browser the other tests use.
function like(name: string) {
  const d: Partial<(typeof devices)[string]> = { ...devices[name] }
  delete d.defaultBrowserType
  return d
}
const figure = (page: Page) => page.locator('#figure')
const zoom = async (page: Page) => parseInt((await page.locator('.zoom output').textContent())!)

/** Two fingers moving apart, as the browser reports them. */
async function pinch(page: Page, from: number, to: number) {
  const b = (await figure(page).boundingBox())!
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2
  const cdp = await page.context().newCDPSession(page)
  const points = (d: number) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(from) })
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(from + ((to - from) * i) / 6) })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

test.describe('on a phone', () => {
  test.use(like('Pixel 7'))

  test('the canvas takes the screen and the panels open over it', async ({ page }) => {
    await page.goto('/')
    const box = (await figure(page).boundingBox())!
    const screen = page.viewportSize()!
    expect(box.width).toBeGreaterThanOrEqual(screen.width - 1)
    expect(box.height).toBeGreaterThan(screen.height * 0.6)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(screen.width)
    for (const name of ['Draw', 'Sheet', 'Designs', 'Undo', 'Redo']) await expect(page.getByRole('banner').getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })

    await page.getByRole('button', { name: 'Details' }).click()
    await expect(page.getByRole('region', { name: 'Details' }).getByLabel('Title')).toHaveValue('Rig the system')
    await page.getByRole('button', { name: /^Steps,/ }).click()
    await expect(page.getByRole('region', { name: 'Details' })).toBeHidden()
    await page.getByRole('region', { name: 'Steps' }).getByRole('button', { name: /Haul/ }).click()
    await expect(page.getByRole('region', { name: 'Steps' })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Steps, 2 of 3' })).toBeVisible()
  })

  test('a finger places symbols, draws ropes and pinches to zoom', async ({ page }) => {
    await page.goto('/')
    const b = (await figure(page).boundingBox())!
    const before = await zoom(page)
    await pinch(page, 40, 120)
    expect(await zoom(page)).toBeGreaterThan(before * 2)
    await page.getByRole('button', { name: 'Fit' }).click()

    await page.getByRole('button', { name: 'Symbols' }).click()
    await page.getByRole('button', { name: 'Bolt hanger' }).click()
    await expect(page.getByRole('region', { name: 'Symbols' })).toBeHidden()
    await page.touchscreen.tap(b.x + 50, b.y + 150)
    await expect(page.locator('[data-item][data-kind="hanger"]')).toHaveCount(1)

    const ropes = await page.locator('[data-kind="rope"]').count()
    await page.getByRole('button', { name: 'Rope (R)' }).click()
    await page.touchscreen.tap(b.x + b.width * 0.3, b.y + b.height * 0.5)
    await page.touchscreen.tap(b.x + b.width * 0.5, b.y + b.height * 0.6)
    await page.getByRole('button', { name: 'Finish' }).click()
    await expect(page.locator('[data-kind="rope"]')).toHaveCount(ropes + 1)
    await expect(page.locator('[data-handle="node"]')).toHaveCount(2)

    // A double tap finishes too, and adds its point once.
    await page.getByRole('button', { name: 'Rope (R)' }).click()
    await page.touchscreen.tap(b.x + b.width * 0.3, b.y + b.height * 0.7)
    await page.touchscreen.tap(b.x + b.width * 0.6, b.y + b.height * 0.75)
    await page.touchscreen.tap(b.x + b.width * 0.6, b.y + b.height * 0.75)
    await expect(page.getByRole('button', { name: 'Finish' })).toBeHidden()
    await expect(page.locator('[data-kind="rope"]')).toHaveCount(ropes + 2)
    await expect(page.locator('[data-handle="node"]')).toHaveCount(2)
  })

  test('the sheet fits the screen', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Sheet' }).click()
    const paper = (await page.locator('.paper').first().boundingBox())!
    expect(paper.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  })
})

test.describe('on a phone on its side', () => {
  test.use(like('Pixel 7 landscape'))

  test('the figure fills the canvas and panels open at the side', async ({ page }) => {
    await page.goto('/')
    expect(await zoom(page)).toBeGreaterThanOrEqual(25)
    await page.getByRole('button', { name: 'Symbols' }).click()
    const panel = (await page.getByRole('region', { name: 'Symbols' }).boundingBox())!
    expect(panel.width).toBeLessThan(page.viewportSize()!.width / 2 + 40)
  })
})

test('phones get icons to install the app with', async ({ request }) => {
  const manifest = await (await request.get('/app.webmanifest')).json()
  const sizes = { 'icon-192.png': 192, 'icon-512.png': 512, 'icon-maskable-512.png': 512, 'apple-touch-icon.png': 180 }
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
  for (const [file, size] of Object.entries(sizes)) {
    const png = await (await request.get(`/${file}`)).body()
    expect(png.readUInt32BE(16), file).toBe(size)
    expect(png.readUInt32BE(20), file).toBe(size)
  }
})
