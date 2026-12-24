import { devices, expect, test, type Page } from '@playwright/test'

// Examples open to look at. Only "Edit a copy" makes one the user's own.
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Designs' })
const saved = (page: Page) => page.getByText('Saved on this device')
async function openExample(page: Page, find: string, name: RegExp) {
  await page.getByRole('button', { name: 'Designs', exact: true }).click()
  await dialog(page).getByRole('group', { name: 'Show', exact: true }).getByRole('button', { name: 'Examples' }).click()
  await dialog(page).getByRole('searchbox').fill(find)
  await dialog(page).getByRole('button', { name }).first().click()
  await expect(dialog(page)).toBeHidden()
}
/** How many designs and documents are stored. */
const stored = (page: Page) => page.evaluate(async () => {
  const name = (await indexedDB.databases())[0].name!
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result) })
  const count = (s: string) => new Promise<number>((ok) => { const r = db.transaction(s).objectStore(s).count(); r.onsuccess = () => ok(r.result) })
  const out = [await count('designs'), await count('documents')]
  db.close()
  return out
})
/** Opens the app and waits until its first drawing is stored: it says "saved" before that, too. */
async function start(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('textbox', { name: 'Design title' })).toBeVisible()
  await expect.poll(async () => (await stored(page))[0]).toBe(1)
  await expect(saved(page)).toBeVisible()
}
const viewed = (page: Page) => page.getByRole('banner').getByRole('heading')
const COUNTERWEIGHT = /Opening steps of a counterweight haul/

test('shows an example drawing without storing or changing it', async ({ page }) => {
  await start(page)
  const mine = await page.getByRole('textbox', { name: 'Design title' }).inputValue()
  const before = await stored(page)
  await openExample(page, 'counterweight', COUNTERWEIGHT)

  await expect(viewed(page)).toHaveText('Opening steps of a counterweight haul')
  await expect(page.getByText('Example, view only')).toBeVisible()
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toHaveCount(0)
  for (const name of ['Undo', 'Add step', 'Delete']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  const about = page.getByRole('complementary', { name: 'About this step' })
  await expect(about).toContainText('Step 1 of')

  // Dragging moves the view, and keys that edit do nothing.
  const figure = page.locator('#figure'), scene = figure.locator('> g'), items = () => scene.innerHTML()
  const at = await scene.getAttribute('transform'), was = await items(), box = (await figure.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 30, { steps: 4 }); await page.mouse.up()
  expect(await scene.getAttribute('transform')).not.toBe(at)
  for (const k of ['Control+a', 'Delete', 'r', 'Control+z']) await page.keyboard.press(k)
  await expect(page.locator('.tool-hint')).toHaveCount(0)
  expect(await items()).toBe(was)

  // The other views work, with nothing to change in them.
  await page.getByRole('button', { name: 'Sheet', exact: true }).click()
  await expect(page.getByLabel('Author or team')).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeEnabled()
  await page.getByRole('button', { name: 'Simulation', exact: true }).click()
  const loads = page.getByRole('complementary', { name: 'Simulation' })
  await loads.getByRole('row').nth(1).getByRole('button').click()
  await expect(loads.getByRole('checkbox').first()).toBeDisabled()
  await loads.getByRole('button', { name: 'Overview' }).click()
  await expect(loads).toContainText('edit a copy')

  // Nothing was stored, and the user's own design comes back.
  await page.waitForTimeout(500)
  expect(await stored(page)).toEqual(before)
  await page.goto('about:blank')
  await page.goto('/')
  await expect(page.getByRole('textbox', { name: 'Design title' })).toHaveValue(mine)
})

test('makes the example shown the user’s own where they are in it', async ({ page }) => {
  await start(page)
  const [designs] = await stored(page)
  await openExample(page, 'counterweight', COUNTERWEIGHT)
  await page.getByRole('navigation', { name: 'Method steps' }).getByRole('button').nth(1).click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await expect(page.getByRole('navigation', { name: 'Method steps' }).getByRole('button').nth(1)).toHaveAttribute('aria-current', 'step')
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await expect(saved(page)).toBeVisible()
  expect((await stored(page))[0]).toBe(designs + 1)
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Design title' })).toHaveValue('Opening steps of a counterweight haul')
})

test('shows an example handbook, and stores it with its drawings once it is to be edited', async ({ page }) => {
  await start(page)
  const before = await stored(page)
  await openExample(page, 'hauling and lowering', /^Hauling and lowering\s*Handbook/)
  await expect(viewed(page)).toHaveText('Hauling and lowering')
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(page.getByRole('complementary', { name: 'Properties' })).toHaveCount(0)
  await expect(page.locator('.pickable')).toHaveCount(0)
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'German' }).click()
  await expect(viewed(page)).toHaveText('Ziehen und Ablassen')

  // The outline leads to a block, and offers nothing else.
  const outline = page.getByRole('navigation', { name: 'Outline' }), last = page.locator('h2.chapter').last()
  await expect(outline.getByRole('button', { name: /Add block|Delete/ })).toHaveCount(0)
  await expect(last).not.toBeInViewport()
  await outline.locator('.outline-item').filter({ hasText: /^Chapter/ }).last().click()
  await expect(last).toBeInViewport()
  await expect(outline.getByRole('button', { name: /Delete/ })).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(await stored(page)).toEqual(before)

  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Ziehen und Ablassen')
  await expect(saved(page)).toBeVisible()
  expect(await stored(page)).toEqual([before[0] + 3, before[1] + 4])
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Hauling and lowering')
})

test('opens an example from a link, at its step and view, and gives the link to share', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await start(page)
  const mine = await page.getByRole('textbox', { name: 'Design title' }).inputValue(), before = await stored(page)
  const steps = page.getByRole('navigation', { name: 'Method steps' }).getByRole('button')

  // Opened anew, as from a mail.
  await page.goto('about:blank')
  await page.goto('/#example=counterweight-haul&step=2&view=simulation')
  await expect(viewed(page)).toHaveText('Opening steps of a counterweight haul')
  await expect(steps.nth(1)).toHaveAttribute('aria-current', 'step')
  await expect(page.getByRole('button', { name: 'Simulation', exact: true })).toHaveAttribute('aria-pressed', 'true')

  // The address follows what is shown, and can be copied.
  await steps.nth(0).click()
  await page.getByRole('button', { name: 'View', exact: true }).click()
  await expect(page).toHaveURL(/\/#example=counterweight-haul$/)
  await page.getByText('Export', { exact: true }).click()
  await page.getByRole('button', { name: 'Copy a link to this example' }).click()
  await expect(page.getByText('Link copied.')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url())

  // Another link, entered while the app is open, to a document in German. A link within it leaves the address alone.
  await page.evaluate(() => { location.hash = '#example=example-handbook&lang=de' })
  await expect(viewed(page)).toHaveText('Ziehen und Ablassen')
  await page.locator('article.document .contents a').last().click()
  await expect(page.locator('h2.chapter').last()).toBeInViewport()
  await expect(page).toHaveURL(/#example=example-handbook&lang=de$/)

  // One that leads nowhere says so and changes nothing.
  await page.evaluate(() => { location.hash = '#example=no-such' })
  await expect(page.getByText('This link leads to an example that is not here.')).toBeVisible()
  await expect(viewed(page)).toHaveText('Ziehen und Ablassen')

  // Nothing was stored. Without the link, the user's own work opens again.
  expect(await stored(page)).toEqual(before)
  await page.goto('about:blank')
  await page.goto('/')
  await expect(page.getByRole('textbox', { name: 'Design title' })).toHaveValue(mine)
})

test('leaves the link behind once the example is the user’s own', async ({ page }) => {
  await page.goto('/#example=example-handbook')
  await expect(viewed(page)).toHaveText('Hauling and lowering')
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Hauling and lowering')
  await expect(page).toHaveURL(/\/$/)
  await expect(saved(page)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Hauling and lowering')
})

test('opens a link to an example of an imported pack, offline', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await page.getByRole('button', { name: 'Designs', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'Content', exact: true }).click()
  await dialog(page).getByLabel('Content pack file').setInputFiles('e2e/fixtures/test-content.ropecanvas-pack.json')
  await expect(dialog(page).getByRole('listitem', { name: 'Test content' })).toBeVisible()
  await dialog(page).getByRole('button', { name: 'Examples', exact: true }).click()
  await dialog(page).getByRole('button', { name: /Lowering on the T1/ }).click()
  await expect(viewed(page)).toHaveText(/Lowering on the T1/)
  const link = page.url()
  expect(link).toContain('#example=')
  await context.setOffline(true)
  await page.goto('about:blank')
  await page.goto(link)
  await expect(viewed(page)).toHaveText(/Lowering on the T1/)
})

test.describe('on a phone', () => {
  const like: Partial<(typeof devices)[string]> = { ...devices['Pixel 7'] }
  delete like.defaultBrowserType
  test.use(like)
  test('shows an example and makes it the user’s own', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('textbox', { name: 'Design title' })).toBeVisible()
    await openExample(page, 'counterweight', COUNTERWEIGHT)
    await expect(viewed(page)).toBeVisible()
    const dock = page.getByRole('navigation', { name: 'Panels' })
    await expect(dock.getByRole('button', { name: 'Symbols' })).toHaveCount(0)
    await dock.getByRole('button', { name: 'Details' }).tap()
    await expect(page.getByRole('region', { name: 'Details' })).toContainText('Step 1 of')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
    const keep = page.getByRole('button', { name: 'Edit a copy' })
    await expect(keep).toBeInViewport({ ratio: 1 })
    await keep.tap()
    await expect(page.getByRole('textbox', { name: 'Design title' })).toHaveValue(/counterweight/)
    await expect(dock.getByRole('button', { name: 'Symbols' })).toBeVisible()
  })
  test('leads through an example handbook by its outline', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('textbox', { name: 'Design title' })).toBeVisible()
    await openExample(page, 'hauling and lowering', /^Hauling and lowering\s*Handbook/)
    // The pages scroll above the dock, not over it.
    await page.getByRole('navigation', { name: 'Panels' }).getByRole('button', { name: 'Outline' }).tap()
    await page.locator('.outline-item').filter({ hasText: /^Chapter/ }).last().tap()
    await expect(page.locator('h2.chapter').last()).toBeInViewport()
    await expect(page.getByRole('region', { name: 'Outline' })).toHaveCount(0)
  })
})
