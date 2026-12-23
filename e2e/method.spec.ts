import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { fingerprint, type Known } from '../src/model/file-format'
import type { Design } from '../src/model/types'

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

test('exports SVG, PNG and a project file that comes back as an update, and asks when both sides changed', async ({ page }) => {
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
  const sent = JSON.parse(await readFile(json.path, 'utf8')) as { design: Design; known: Known }
  const key = `design:${sent.design.id}`
  expect(sent.known[key]).toEqual([fingerprint({ of: 'design', item: sent.design })])
  const title = page.getByRole('textbox', { name: 'Design title' })
  const bring = async (name: string, file: object) => {
    // The message of the import before comes up a moment before its dialog closes.
    await expect(page.getByRole('dialog', { name: 'Designs' })).toBeHidden()
    await page.getByRole('button', { name: 'Designs' }).click()
    await page.getByLabel('Project file').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  }

  // The same file again changes nothing.
  await bring('same.json', sent)
  await expect(page.getByText('Imported: 1 unchanged.')).toBeVisible()
  await expect(title).toHaveValue('Export me')
  // Someone else changes it and sends it back: their file builds on the state sent, so it updates the one here.
  const changed = { ...sent.design, title: 'Changed elsewhere', updated: sent.design.updated + 1 }
  await bring('back.json', { ...sent, design: changed, known: { [key]: [...sent.known[key], fingerprint({ of: 'design', item: changed })] } })
  await expect(page.getByText('Imported: 1 updated.')).toBeVisible()
  await expect(title).toHaveValue('Changed elsewhere')
  await expect(hits(page, 'rope')).toHaveCount(1)
  // The first file again is older than the state here: it is kept.
  await bring('old.json', sent)
  await expect(page.getByText('Imported: 1 kept as changed here.')).toBeVisible()
  await expect(title).toHaveValue('Changed elsewhere')

  // A file that says nothing of what it builds on, with other content: asked, and by default both are kept.
  await bring('other.json', { format: 'ropecanvas', version: 8, design: { ...sent.design, title: 'Changed both' } })
  const ask = page.getByRole('region', { name: 'Changed on both sides' })
  await expect(ask.getByRole('combobox', { name: 'What to keep of “Changed both”' })).toHaveValue('both')
  if (process.env.SHOTS) await page.getByRole('dialog', { name: 'Designs' }).screenshot({ path: `${process.env.SHOTS}/import-conflicts.png` })
  await ask.getByRole('button', { name: 'Import' }).click()
  await expect(page.getByText('Imported: 1 imported as a copy.')).toBeVisible()
  await expect(title).toHaveValue('Changed both (imported)')
  // Or the file's is used in place of the one here.
  await bring('other.json', { format: 'ropecanvas', version: 8, design: { ...sent.design, title: 'Changed both' } })
  await ask.getByRole('combobox').selectOption('theirs')
  await ask.getByRole('button', { name: 'Import' }).click()
  await expect(page.getByText('Imported: 1 updated.')).toBeVisible()
  await expect(title).toHaveValue('Changed both')
  await page.getByRole('button', { name: 'Designs' }).click()
  await expect(page.getByRole('dialog', { name: 'Designs' }).locator('.design b')).toContainText(['Changed both'])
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

test('makes the loops of knots longer and turns them', async ({ page }) => {
  const at = await blank(page)
  await symbol(page, 'Double figure-eight').click()
  await page.mouse.click(...at(400, 380))
  await symbol(page, 'Carabiner').click()
  await page.mouse.click(...at(250, 160))
  await page.keyboard.press('Escape')
  const knot = await center(page, 'double-eight-loops'), clip = (await hits(page, 'carabiner').boundingBox())!
  await page.mouse.click(knot.x, knot.y)
  const loops = page.locator('[data-handle="loop"]')
  await expect(loops).toHaveCount(2)
  const middle = async (l: typeof loops) => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 6 }); await page.mouse.up()
  }

  // Dragged near a connector, the loop goes to its bar.
  const usual = await middle(loops.first())
  await drag(usual, { x: clip.x + clip.width / 2 + 4, y: clip.y + clip.height - 8 })
  const clipped = await middle(loops.first())
  expect(Math.abs(clipped.x - clip.x - clip.width / 2)).toBeLessThan(12)
  expect(clipped.y).toBeLessThan(usual.y - 60)
  const length = await page.getByLabel('Length of loop 1').inputValue()
  expect(Number(length)).toBeGreaterThan(1.3)
  await expect(page.getByLabel('Length of loop 2')).toHaveValue('1')
  await saved(page)
  await page.reload()
  const again = await center(page, 'double-eight-loops')
  await page.mouse.click(again.x + 30, again.y + 60)
  await expect(page.getByLabel('Length of loop 1')).toHaveValue(length)

  await loops.first().dblclick()
  await expect(page.getByLabel('Length of loop 1')).toHaveValue('1')
  await page.getByLabel('Length of loop 2').fill('2')
  await expect(page.getByLabel('Length of loop 2')).toHaveValue('2')
  await page.getByRole('button', { name: 'Reset the loops' }).click()
  await expect(page.getByLabel('Length of loop 2')).toHaveValue('1')
})

test('adds and removes points of a rope by double-clicking', async ({ page }) => {
  const at = await blank(page)
  await page.keyboard.press('r')
  await page.mouse.click(...at(300, 200))
  await page.mouse.click(...at(300, 440))
  await page.keyboard.press('Enter')
  const points = page.locator('[data-handle="node"]')
  await expect(points).toHaveCount(2)
  await page.mouse.dblclick(...at(300, 260))
  await expect(points).toHaveCount(3)
  await points.nth(1).dblclick()
  await expect(points).toHaveCount(2)
})

test('makes the loop at the end of a rope longer', async ({ page }) => {
  const at = await blank(page)
  await symbol(page, 'Carabiner').click()
  await page.mouse.click(...at(400, 120))
  await page.keyboard.press('Escape')
  const clip = (await hits(page, 'carabiner').boundingBox())!
  await page.keyboard.press('r')
  await page.mouse.click(clip.x + clip.width / 2, clip.y + clip.height - 6)
  await page.mouse.click(...at(400, 480))
  await page.keyboard.press('Enter')
  await page.getByLabel('Start knot').selectOption('eight-loop')
  const loop = page.locator('[data-handle="end-loop"]')
  await expect(loop).toHaveCount(1)
  const from = (await loop.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2, from.y + 90, { steps: 5 })
  await page.mouse.up()
  expect((await loop.boundingBox())!.y).toBeGreaterThan(from.y + 70)
  await page.keyboard.press('Control+z')
  expect((await loop.boundingBox())!.y).toBeCloseTo(from.y, 0)
})
