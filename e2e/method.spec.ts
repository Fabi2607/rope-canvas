import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const symbol = (page: Page, name: string) => page.getByRole('complementary', { name: 'Symbol library' }).getByRole('button', { name, exact: true })
const tool = (page: Page, name: string) => page.getByRole('toolbar').getByRole('button', { name, exact: true })
const hits = (page: Page, kind: string) => page.locator(`[data-item][data-kind="${kind}"]`)
const saved = (page: Page) => expect(page.getByText('Saved on this device')).toBeVisible()

async function blank(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'New design' }).click()
  await expect(page.getByRole('textbox', { name: 'Design title' })).toHaveValue('Untitled method')
  const box = (await page.locator('#figure').boundingBox())!
  return (x: number, y: number) => [box.x + x, box.y + y] as const
}
const center = async (page: Page, kind: string) => { const b = (await hits(page, kind).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }

async function drawHaul(page: Page, at: (x: number, y: number) => readonly [number, number]) {
  await symbol(page, 'Pulley').click()
  await page.mouse.click(...at(400, 200))
  await symbol(page, 'Load').click()
  await page.mouse.click(...at(480, 420))
  await page.keyboard.press('Escape')
  const load = await center(page, 'load')
  const pulley = await center(page, 'pulley')
  await page.keyboard.press('r')
  await page.mouse.click(load.x, load.y - 20)
  await page.mouse.click(pulley.x, pulley.y + 8)
  await page.mouse.click(...at(300, 420))
  await page.keyboard.press('Enter')
  await expect(hits(page, 'rope')).toHaveCount(1)
}

test('draws a method offline, reloads it and prints it', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await context.setOffline(true)

  const at = await blank(page)
  await page.getByRole('textbox', { name: 'Design title' }).fill('Offline haul')
  await drawHaul(page, at)
  const rope = () => hits(page, 'rope').getAttribute('d')
  expect(await rope()).toContain('A14 14') // wraps the sheave

  // The rope follows the pulley.
  await page.keyboard.press('Escape')
  const before = await rope()
  const p = await center(page, 'pulley')
  await page.mouse.move(p.x, p.y - 20)
  await page.mouse.down()
  await page.mouse.move(p.x - 60, p.y + 30, { steps: 5 })
  await page.mouse.up()
  const after = await rope()
  expect(after).not.toBe(before)
  await page.keyboard.press('Control+z')
  expect(await rope()).toBe(before)
  await page.keyboard.press('Control+Shift+z')
  expect(await rope()).toBe(after)

  await page.keyboard.press('Escape')
  await page.getByLabel('Title', { exact: true }).fill('Rig')
  await page.getByRole('button', { name: 'Add step' }).click()
  await page.getByLabel('Title', { exact: true }).fill('Haul')
  await page.getByLabel('Instructions').fill('Pull on command.')
  await saved(page)

  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Design title' })).toHaveValue('Offline haul')
  await page.getByRole('navigation', { name: 'Method steps' }).getByRole('button', { name: /Haul/ }).click()
  expect(await rope()).toBe(after)

  await page.getByRole('button', { name: 'Sheet', exact: true }).click()
  await expect(page.getByRole('img', { name: /Figure/ })).toHaveCount(2)
  await expect(page.getByRole('row', { name: '1 Pulley' })).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText('Pull on command.')).toBeVisible()
  await expect(page.getByRole('banner').getByText('Undo')).toBeHidden()
  expect(errors).toEqual([])
})

test('exports SVG, PNG and a project file that imports again', async ({ page }) => {
  const at = await blank(page)
  await drawHaul(page, at)
  await page.getByRole('textbox', { name: 'Design title' }).fill('Export me')
  const get = async (item: string) => {
    await page.getByRole('banner').getByText('Export', { exact: true }).click()
    const wait = page.waitForEvent('download')
    await page.getByRole('button', { name: item }).click()
    const d = await wait
    return { name: d.suggestedFilename(), path: await d.path() }
  }
  const svg = await get('This figure as SVG')
  expect(svg.name).toBe('export-me-step-1.svg')
  expect(await readFile(svg.path, 'utf8')).toContain('A14 14')
  const png = await get('This figure as PNG')
  expect((await readFile(png.path)).subarray(1, 4).toString()).toBe('PNG')
  const json = await get('Project file')

  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByLabel('Project file').setInputFiles(json.path)
  await expect(page.getByRole('textbox', { name: 'Design title' })).toHaveValue('Export me (imported)')
  await expect(hits(page, 'rope')).toHaveCount(1)
})

test('edits with slack, copy, groups, layers and later steps', async ({ page }) => {
  const at = await blank(page)
  await drawHaul(page, at)
  await expect(page.getByRole('heading', { name: 'Rope', exact: true })).toBeVisible()

  await expect(page.getByLabel('Start knot')).toHaveValue('eight-loop')
  await expect(page.getByLabel('End knot')).toHaveValue('none')
  await page.getByLabel('End knot').selectOption('Bowline')
  const diamond = page.locator('[data-handle="bend"]').first()
  const b = (await diamond.boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + 50, b.y + 40, { steps: 4 })
  await page.mouse.up()
  expect(await hits(page, 'rope').getAttribute('d')).toContain('Q')

  await page.keyboard.press('Control+a')
  await page.getByRole('button', { name: 'Group', exact: true }).click()
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+v')
  await expect(hits(page, 'pulley')).toHaveCount(2)
  await page.keyboard.press('Delete')
  await expect(hits(page, 'pulley')).toHaveCount(1)

  await page.getByRole('button', { name: 'Add step' }).click()
  await page.getByRole('navigation').getByRole('button', { name: /^1/ }).click()
  await symbol(page, 'Bolt hanger').click()
  await page.mouse.click(...at(150, 150))
  await page.getByRole('button', { name: 'Copy to later steps' }).click()
  await page.getByRole('navigation').getByRole('button', { name: /^2/ }).click()
  await expect(hits(page, 'hanger')).toHaveCount(1)

  await page.getByRole('listitem').filter({ hasText: 'Gear & people' }).getByRole('button', { name: 'Lock' }).click()
  await expect(hits(page, 'hanger')).toHaveCount(0)
  await expect(hits(page, 'rope')).toHaveCount(1)
})

test('draws terrain, arrows, text and a magnifier, and drops symbols', async ({ page }) => {
  const at = await blank(page)
  await tool(page, 'Terrain').click()
  for (const [x, y] of [[100, 400], [400, 400], [400, 500]] as const) await page.mouse.click(...at(x, y))
  await page.keyboard.press('Enter')
  await expect(hits(page, 'terrain')).toHaveCount(1)
  for (const [name, kind] of [['Arrow', 'arrow'], ['Dimension', 'arrow'], ['Magnifier', 'inset']] as const) {
    await tool(page, name).click()
    await page.mouse.move(...at(200, 250))
    await page.mouse.down()
    await page.mouse.move(...at(330, 200), { steps: 3 })
    await page.mouse.up()
    await expect(hits(page, kind).first()).toBeAttached()
  }
  await page.keyboard.press('t')
  await page.mouse.click(...at(500, 300))
  await page.keyboard.type('STRETCHER CLEAR')
  await expect(page.locator('#figure').getByText('STRETCHER CLEAR')).toBeVisible()
  await symbol(page, 'Boulder').dragTo(page.locator('#figure'), { targetPosition: { x: 600, y: 420 } })
  await expect(hits(page, 'boulder')).toHaveCount(1)
})

test('puts a rope section in front of gear from the canvas or the list', async ({ page }) => {
  const at = await blank(page)
  await drawHaul(page, at)
  // The rope is selected after drawing: each section has a numbered tag on the canvas and a row in the list.
  const props = page.getByRole('complementary', { name: 'Properties' })
  const first = props.getByRole('radiogroup', { name: /^Section 1, Load to Pulley/ })
  await expect(first.getByRole('radio', { name: 'Auto' })).toHaveAttribute('aria-checked', 'true')
  const tag = page.locator('[data-section="0"]')
  await tag.click()
  await expect(first.getByRole('radio', { name: 'Front' })).toHaveAttribute('aria-checked', 'true')
  await tag.click()
  await expect(first.getByRole('radio', { name: 'Behind' })).toHaveAttribute('aria-checked', 'true')

  // Pointing at a row lights its section on the canvas; the list sets it directly.
  await first.getByRole('radio', { name: 'Auto' }).hover()
  await expect(page.locator('.section-lit')).toHaveCount(1)
  await first.getByRole('radio', { name: 'Auto' }).click()
  await expect(page.locator('.section-tag.auto')).toHaveCount(2)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.section-tag.behind')).toHaveCount(1)
})

test('ties a rope on to the tail of a knot', async ({ page }) => {
  const at = await blank(page)
  await drawHaul(page, at)
  await page.keyboard.press('Escape')
  const first = await hits(page, 'rope').getAttribute('d')
  // The haul line starts with a knot at the load: its tail is a port while drawing a rope.
  await page.keyboard.press('r')
  const tail = page.locator('[data-tail="start-tail"]')
  await expect(tail).toHaveCount(1)
  const t = (await tail.boundingBox())!
  await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2)
  await page.mouse.click(...at(600, 500))
  await page.keyboard.press('Enter')
  await expect(hits(page, 'rope')).toHaveCount(2)
  await expect(page.getByRole('complementary', { name: 'Properties' }).getByText(/Rope, knot tail → Free end/)).toBeVisible()

  // The tied-on rope follows the knot when the load moves.
  await page.keyboard.press('Escape')
  const second = () => hits(page, 'rope').nth(1).getAttribute('d')
  const before = await second()
  const l = (await hits(page, 'load').boundingBox())!
  await page.mouse.move(l.x + l.width / 2, l.y + l.height * 0.7)
  await page.mouse.down()
  await page.mouse.move(l.x + l.width / 2 + 60, l.y + l.height * 0.7 + 20, { steps: 5 })
  await page.mouse.up()
  expect(await second()).not.toBe(before)
  expect(await hits(page, 'rope').first().getAttribute('d')).not.toBe(first)
})
