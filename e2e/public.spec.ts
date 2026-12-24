import { expect, test } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'
import { newDesign, newGear } from '../src/model/ops'
import { toFile } from '../src/model/file-format'
import { OWN } from '../src/examples/own'

test('the public build contains no third-party content', () => {
  const files = readdirSync('dist-public', { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/\.woff2?$/.test(f.name))
  const all = files.map((f) => readFileSync(`${f.parentPath}/${f.name}`, 'utf8')).join('\n')
  expect(files.length).toBeGreaterThan(5)
  expect(all).toContain('Bobbin descender')
  for (const word of [/petzl/i, /rescue handbook/i, /tech tip/i, /bergwacht/i, /merriweather/i, /\b(stop descender|maestro|croll|traxion|tandem|freino|william|attache|vulcan|oxan|triact)\b/i]) expect(all.match(word)?.[0]).toBeUndefined()
})

test('the public build works without products and shows a generic symbol instead', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const library = page.getByRole('complementary', { name: 'Symbol library' })
  await expect(library.getByRole('button', { name: 'Bobbin descender', exact: true })).toBeVisible()
  await expect(library.getByLabel('Version')).toHaveCount(0)

  const design = newDesign('With a product')
  design.steps[0].items = [newGear('bobbin', { x: 0, y: 0 }, { id: 'g', model: 'acme-t1' })]
  const dialog = page.getByRole('dialog', { name: 'Designs' })
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByLabel('Project file').setInputFiles({ name: 'd.json', mimeType: 'application/json', buffer: Buffer.from(toFile(design)) })
  await expect(page.locator('[data-item]')).toHaveCount(1)
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Examples' }).click()
  await dialog.getByRole('button', { name: 'Show drawings' }).click()
  await expect(dialog.locator('.group .design')).toHaveCount(OWN.length + 1)
  // Our own documents only: other notices come with their packs.
  await dialog.getByRole('button', { name: 'Show documents' }).click()
  await expect(dialog.getByRole('region', { name: 'Hauling and lowering' }).locator('.design b')).toHaveText(['Lowering from a tripod', 'Hauling and lowering'])
  expect(errors).toEqual([])
})

test('imports a pack of devices, styles and examples into the public build, and a team logo for a style', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByText('Saved on this device')).toBeAttached()
  const library = page.getByRole('complementary', { name: 'Symbol library' })
  await expect(library.getByLabel('Version')).toHaveCount(0)

  const dialog = page.getByRole('dialog', { name: 'Designs' })
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Content', exact: true }).click()
  await expect(dialog.getByText('No content packs installed.')).toBeVisible()
  await dialog.getByLabel('Content pack file').setInputFiles('e2e/fixtures/test-content.ropecanvas-pack.json')
  await expect(dialog.getByRole('listitem', { name: 'Test content' })).toContainText(`Imported · version`)
  await expect(dialog.getByRole('listitem', { name: 'Test content' })).toContainText('1 device, 1 rope')
  await expect(dialog.getByRole('listitem', { name: 'Test content' })).toContainText('1 example')

  // Its example is in the library under its own heading, and its group makes a notice.
  await dialog.getByRole('button', { name: 'Examples' }).click()
  await expect(dialog.getByRole('region', { name: 'Test: lowering' }).getByRole('button', { name: /Lowering on the T1/ })).toContainText('Test content, figure 1')
  await expect(dialog.getByRole('region', { name: 'Test: lowering' }).getByRole('button', { name: /^Test: lowering\s*Notice, 1 drawing/ })).toBeVisible()
  // By pack, notices stand with the drawings of theirs, and what comes with the app first.
  await dialog.getByLabel('Group by').selectOption('Content pack')
  await expect(dialog.getByRole('region', { name: 'Test content' }).locator('.design')).toHaveCount(2)
  await expect(dialog.getByRole('region', { name: 'Built into this app' }).locator('.design')).toHaveCount(OWN.length + 1 + 2)
  await dialog.getByLabel('Group by').selectOption('Topic')
  await dialog.getByRole('button', { name: 'Content', exact: true }).click()

  // A logo for the style, kept with the pack on this device.
  const style = dialog.getByRole('listitem', { name: 'Test content' })
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  // The pack's own height, 15 mm, though it is not among the usual choices.
  await expect(style.getByLabel('Height')).toHaveValue('15')
  await style.getByLabel('Logo for Team').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png })
  await expect(style.getByRole('img', { name: 'Logo of Team' })).toHaveAttribute('src', /^data:image\/png/)
  const [file] = await Promise.all([page.waitForEvent('download'), style.getByRole('button', { name: 'Export pack file' }).click()])
  expect(readFileSync((await file.path())!, 'utf8')).toContain('"logo":{"src":"data:image/png;base64,')
  await dialog.getByRole('button', { name: 'Close' }).click()

  // The devices are in the library, and stay after a reload.
  await page.reload()
  await expect(page.getByText('Saved on this device')).toBeAttached()
  await expect(library.getByLabel('Version')).toBeVisible()
  await library.getByLabel('Version').selectOption('Acme products')
  await expect(library.getByRole('button', { name: 'Acme T1' })).toBeVisible()

  // So are its ropes, with the stretch on their labels.
  await page.getByRole('button', { name: 'Simulation', exact: true }).click()
  const panel = page.getByRole('complementary', { name: 'Simulation' })
  await panel.getByRole('row').filter({ hasText: '%' }).last().getByRole('button').click()
  await panel.getByLabel('Kind of rope').selectOption('Line 11 mm')
  await expect(panel.getByLabel('Static elongation (%)')).toHaveValue('2')
  await page.getByRole('button', { name: 'Draw', exact: true }).click()
  await expect(page.getByRole('complementary', { name: 'Properties' }).getByLabel('Kind of rope')).toHaveValue('acme-line')

  // A notice in the style shows the logo in its title row.
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Documents' }).click()
  await dialog.getByRole('button', { name: 'New notice' }).click()
  await page.getByRole('complementary', { name: 'Properties' }).getByLabel('Style').selectOption('Team')
  await expect(page.locator('article.document .doc-logo-row img.doc-logo')).toBeVisible()

  // Turned off, it stays on the device but nothing of it is in use, also after a reload.
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Content', exact: true }).click()
  await style.getByLabel('In use').uncheck()
  await expect(style.getByLabel('Height')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Examples' }).click()
  await expect(dialog.getByRole('region', { name: 'Hauling and lowering' })).toBeVisible()
  await expect(dialog.getByRole('region', { name: 'Test: lowering' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('article.document')).toHaveClass(/style-ropecanvas/)
  await expect(page.getByText('Saved on this device')).toBeVisible()
  await page.reload()
  await expect(page.locator('article.document')).toHaveClass(/style-ropecanvas/)
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'My designs' }).click()
  await dialog.locator('.design').first().click()
  await expect(library).toBeVisible()
  await expect(library.getByLabel('Version')).toHaveCount(0)

  // Turned on again, the notice has its style and logo back.
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Content', exact: true }).click()
  await style.getByLabel('In use').check()
  await expect(style.getByRole('img', { name: 'Logo of Team' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Documents' }).click()
  await dialog.locator('.doc-row .design').first().click()
  await expect(page.locator('article.document .doc-logo-row img.doc-logo')).toBeVisible()

  // Removed, the devices go and the notice falls back to the default style.
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Content', exact: true }).click()
  const item = dialog.getByRole('listitem', { name: 'Test content' })
  await item.getByRole('button', { name: 'Remove…' }).click()
  await item.getByRole('button', { name: 'Remove for good' }).click()
  await expect(dialog.getByText('No content packs installed.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('article.document')).toHaveClass(/style-ropecanvas/)
  expect(errors).toEqual([])
})

test('refuses a pack that holds more than shapes', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Saved on this device')).toBeAttached()
  const dialog = page.getByRole('dialog', { name: 'Designs' })
  await page.getByRole('button', { name: 'Designs' }).click()
  await dialog.getByRole('button', { name: 'Content', exact: true }).click()
  const bad = { format: 'ropecanvas-pack', id: 'bad', name: 'Bad', devices: [{ id: 'x-roll', kind: 'pulley', brand: 'X', name: 'Roll', box: [-20, -30, 20, 20], ports: [{ id: 'eye', x: 0, y: -22 }, { id: 'wheel', x: 0, y: 0, r: 12 }], art: { back: '<script>alert(1)</script>' } }] }
  await dialog.getByLabel('Content pack file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) })
  await expect(page.getByText('Roll: <script> is not allowed in a drawing.')).toBeVisible()
  await expect(dialog.getByText('No content packs installed.')).toBeVisible()
})
