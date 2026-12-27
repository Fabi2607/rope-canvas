import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

/** Opens a copy of our own handbook to edit. */
async function handbook(page: Page) {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: 'Designs' })
  await page.getByRole('button', { name: 'Designs', exact: true }).click()
  await dialog.getByRole('button', { name: 'Examples' }).click()
  await dialog.getByRole('region', { name: 'Hauling and lowering' }).getByRole('button', { name: /^Hauling and lowering Handbook/ }).click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await expect(page.getByText('Saved on this device')).toBeVisible()
}
const menu = async (page: Page, item: string | RegExp) => { await page.getByText('Export', { exact: true }).click(); await page.getByRole('button', { name: item }).click() }
const title = (page: Page) => page.getByLabel('Document title')

test('a handbook goes to another browser as a zip file of its folder, and comes back changed', async ({ page, browser }) => {
  await handbook(page)
  await title(page).fill('Our handbook')
  const [file] = await Promise.all([page.waitForEvent('download'), menu(page, 'Folder as a zip file')])
  expect(file.suggestedFilename()).toBe('our-handbook.zip')

  const other = await (await browser.newContext()).newPage()
  await other.goto('/')
  await other.getByRole('button', { name: 'Designs', exact: true }).click()
  await other.getByLabel('Project file').setInputFiles({ name: 'x.zip', mimeType: 'application/zip', buffer: readFileSync(await file.path()) })
  await expect(title(other)).toHaveValue('Our handbook')
  await title(other).fill('Our handbook, revised')
  const [back] = await Promise.all([other.waitForEvent('download'), menu(other, 'Folder as a zip file')])

  await page.getByRole('button', { name: 'Designs', exact: true }).click()
  await page.getByLabel('Project file').setInputFiles({ name: 'y.zip', mimeType: 'application/zip', buffer: readFileSync(await back.path()) })
  await expect(page.locator('.toast')).toContainText('1 updated')
  await expect(title(page)).toHaveValue('Our handbook, revised')
})

test('a handbook is saved in a folder, with only what changed, and brings in what others changed there', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // The browser's own private folder takes the place of one the user picks: it has the same handles.
  await page.addInitScript(() => { (window as unknown as { showDirectoryPicker: unknown }).showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('picked', { create: true }) })
  await handbook(page)
  await title(page).fill('Our handbook')
  await menu(page, 'Save in a folder…')
  await expect(page.locator('.toast')).toHaveText(/^Saved in the folder “picked”: \d+ files written\.$/)
  await title(page).fill('Second title')
  await menu(page, 'Save in the folder “picked”')
  await expect(page.locator('.toast')).toHaveText('Saved in the folder “picked”: 1 file written.')

  // Somebody else changes the handbook and says which state theirs builds on; it is brought in with the next save.
  const change = (to: string, name = 'handbook.ropecanvas.json') => page.evaluate(async ([to, name]) => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('picked')
    const file = JSON.parse(await (await (await dir.getFileHandle('handbook.ropecanvas.json')).getFile()).text())
    file.documents[0].title.en = to
    const w = await (await dir.getFileHandle(name, { create: true })).createWritable()
    await w.write(JSON.stringify(file)); await w.close()
  }, [to, name])
  await change('Title by Ben')
  // The folder is remembered after a new start.
  await page.reload()
  await expect(title(page)).toHaveValue('Second title')
  await menu(page, 'Save in the folder “picked”')
  await expect(title(page)).toHaveValue('Title by Ben')

  // Both changed it, and the sync client left theirs beside ours.
  await change('Title by Kim', 'handbook.ropecanvas (conflicted copy 2026-12-27 120000).json')
  await title(page).fill('Mine')
  await menu(page, 'Save in the folder “picked”')
  const question = page.getByRole('dialog', { name: 'Changed on both sides' })
  await expect(question).toContainText('Title by Kim')
  await question.getByRole('combobox').selectOption('mine')
  await question.getByRole('button', { name: 'Import' }).click()
  await expect(page.locator('.toast')).toContainText('1 second version cleared up')
  await expect(title(page)).toHaveValue('Mine')

  // Imported as a folder, nothing is new.
  await page.getByRole('button', { name: 'Designs', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Designs' })
  await dialog.getByRole('button', { name: 'Documents' }).click()
  await dialog.getByRole('button', { name: 'Import folder' }).click()
  await expect(page.locator('.toast')).toContainText(/^Imported: \d+ unchanged/)
  expect(errors).toEqual([])
})
