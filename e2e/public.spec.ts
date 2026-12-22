import { expect, test } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'
import { newDesign, newGear } from '../src/model/ops'
import { toFile } from '../src/model/file-format'
import { PETZL } from '../packs/petzl/devices'
import { CASES } from '../src/cases'
import { OWN } from '../src/examples/own'

// The build made by `npm run build:public`.
const PUBLIC = 'http://localhost:4318'

test('the public build contains no third-party content', () => {
  const files = readdirSync('dist-public', { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/\.woff2?$/.test(f.name))
  const all = files.map((f) => readFileSync(`${f.parentPath}/${f.name}`, 'utf8')).join('\n')
  expect(files.length).toBeGreaterThan(5)
  expect(all).toContain('Bobbin descender')
  for (const word of [/petzl/i, /rescue handbook/i, /tech tip/i, /bergwacht/i, /merriweather/i, /\b(stop descender|maestro|croll|traxion|tandem|freino|william|attache|vulcan|oxan|triact)\b/i]) expect(all.match(word)?.[0]).toBeUndefined()
  // Titles of the cases and names of the products, whatever is added later.
  for (const c of CASES) expect(all.includes(c.design.title) && c.design.title.length > 8, c.design.title).toBe(false)
  for (const p of PETZL) expect(all.includes(p.id), p.id).toBe(false)
})

test('the public build works without products and shows a generic symbol instead', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(PUBLIC)
  const library = page.getByRole('complementary', { name: 'Symbol library' })
  await expect(library.getByRole('button', { name: 'Bobbin descender' })).toBeVisible()
  await expect(library.getByLabel('Version')).toHaveCount(0)

  const design = newDesign('With a product')
  design.steps[0].items = [newGear('bobbin', { x: 0, y: 0 }, { id: 'g', model: 'petzl-stop' })]
  const dialog = page.getByRole('dialog', { name: 'Designs' })
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByLabel('Project file').setInputFiles({ name: 'd.json', mimeType: 'application/json', buffer: Buffer.from(toFile(design)) })
  await expect(page.locator('[data-item]')).toHaveCount(1)
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Examples' }).click()
  await expect(dialog.locator('section:not([aria-label="Notices and handbooks"]) .design')).toHaveCount(OWN.length + 1)
  // Our own documents only: notices of reference cases leave with their cases.
  await expect(dialog.getByRole('region', { name: 'Notices and handbooks' }).locator('.design b')).toHaveText(['Lowering from a tripod', 'Hauling and lowering'])
  expect(errors).toEqual([])
})

test('imports device and style packs into the public build, and a team logo for a style', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(PUBLIC)
  await expect(page.getByText('Saved on this device')).toBeAttached()
  const library = page.getByRole('complementary', { name: 'Symbol library' })
  await expect(library.getByLabel('Version')).toHaveCount(0)

  const dialog = page.getByRole('dialog', { name: 'Designs' })
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Content' }).click()
  await expect(dialog.getByText('No content packs installed.')).toBeVisible()
  for (const file of ['packs/out/petzl.ropecanvas-pack.json', 'e2e/fixtures/team-style.ropecanvas-pack.json']) await dialog.getByLabel('Content pack file').setInputFiles(file)
  await expect(dialog.getByRole('listitem', { name: 'Petzl devices' })).toContainText(`Imported · version`)
  await expect(dialog.getByRole('listitem', { name: 'Petzl devices' })).toContainText(`${PETZL.length} devices`)

  // A logo for the style, kept with the pack on this device.
  const style = dialog.getByRole('listitem', { name: 'Team test style' })
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  await style.getByLabel('Logo for Team').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png })
  await expect(style.getByRole('img', { name: 'Logo of Team' })).toHaveAttribute('src', /^data:image\/png/)
  const [file] = await Promise.all([page.waitForEvent('download'), style.getByRole('button', { name: 'Export pack file' }).click()])
  expect(readFileSync((await file.path())!, 'utf8')).toContain('"logo":{"src":"data:image/png;base64,')
  await dialog.getByRole('button', { name: 'Close' }).click()

  // The devices are in the library, and stay after a reload.
  await page.reload()
  await expect(page.getByText('Saved on this device')).toBeAttached()
  await expect(library.getByLabel('Version')).toBeVisible()
  await library.getByLabel('Version').selectOption('Petzl')
  await expect(library.getByRole('button', { name: 'Petzl RESCUE M' })).toBeVisible()

  // A notice in the style shows the logo in its title row.
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Documents' }).click()
  await dialog.getByRole('button', { name: 'New notice' }).click()
  await page.getByRole('complementary', { name: 'Properties' }).getByLabel('Style').selectOption('Team')
  await expect(page.locator('article.document .doc-logo-row img.doc-logo')).toBeVisible()

  // Removed, the devices go and the notice falls back to the default style.
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Content' }).click()
  for (const name of ['Petzl devices', 'Team test style']) {
    const item = dialog.getByRole('listitem', { name })
    await item.getByRole('button', { name: 'Remove…' }).click()
    await item.getByRole('button', { name: 'Remove for good' }).click()
  }
  await expect(dialog.getByText('No content packs installed.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('article.document')).toHaveClass(/style-ropecanvas/)
  expect(errors).toEqual([])
})

test('refuses a pack that holds more than shapes', async ({ page }) => {
  await page.goto(PUBLIC)
  await expect(page.getByText('Saved on this device')).toBeAttached()
  const dialog = page.getByRole('dialog', { name: 'Designs' })
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Content' }).click()
  const bad = { format: 'ropecanvas-pack', id: 'bad', name: 'Bad', devices: [{ id: 'x-roll', kind: 'pulley', brand: 'X', name: 'Roll', box: [-20, -30, 20, 20], ports: [{ id: 'eye', x: 0, y: -22 }, { id: 'wheel', x: 0, y: 0, r: 12 }], art: { back: '<script>alert(1)</script>' } }] }
  await dialog.getByLabel('Content pack file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) })
  await expect(page.getByText('Roll: <script> is not allowed in a drawing.')).toBeVisible()
  await expect(dialog.getByText('No content packs installed.')).toBeVisible()
})
