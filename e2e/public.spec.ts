import { expect, test } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'
import { newDesign, newGear } from '../src/model/ops'
import { toFile } from '../src/model/file-format'
import { PETZL } from '../src/model/petzl'
import { CASES } from '../src/cases'
import { OWN } from '../src/examples/own'

// The build made by `npm run build:public`.
const PUBLIC = 'http://localhost:4318'

test('the public build contains no third-party content', () => {
  const files = readdirSync('dist-public', { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/\.woff2?$/.test(f.name))
  const all = files.map((f) => readFileSync(`${f.parentPath}/${f.name}`, 'utf8')).join('\n')
  expect(files.length).toBeGreaterThan(5)
  expect(all).toContain('Bobbin descender')
  for (const word of [/petzl/i, /rescue handbook/i, /tech tip/i, /\b(stop descender|maestro|croll|traxion|tandem|freino|william|attache|vulcan|oxan|triact)\b/i]) expect(all.match(word)?.[0]).toBeUndefined()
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
