import { devices, expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const SHOTS = process.env.SHOTS
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }) }
const outline = (page: Page) => page.getByRole('navigation', { name: 'Outline' })
const panel = (page: Page) => page.getByRole('complementary', { name: 'Properties' })
const paper = (page: Page) => page.locator('article.document')
const saved = (page: Page) => expect(page.getByText('Saved on this device')).toBeVisible()

async function add(page: Page, type: string) {
  await outline(page).getByRole('button', { name: /^Add block/ }).click()
  await outline(page).getByRole('group', { name: 'Block types' }).getByRole('button', { name: type, exact: true }).click()
}

/** A first visit stores the Z-rig example, so a document has a drawing to show. */
async function withExample(page: Page) {
  await page.goto('/')
  await saved(page)
}

async function newNotice(page: Page) {
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'Documents' }).click()
  await page.getByRole('button', { name: 'New notice' }).click()
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Untitled notice')
}

test('writes a notice with figures, reloads it and goes to a drawing and back', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await withExample(page)
  await newNotice(page)
  await page.getByRole('textbox', { name: 'Document title' }).fill('Hauling over an edge')

  await add(page, 'Heading')
  await panel(page).getByLabel('Text').fill('Setting up')
  await add(page, 'Paragraph')
  await panel(page).getByLabel('Text').fill('A 3:1 haul lifts the stretcher.')

  // A figure asks for its drawing: a design, then a step.
  await add(page, 'Figure')
  const picker = page.getByRole('dialog', { name: 'Choose a drawing' })
  await picker.getByRole('button', { name: /3:1 haul over an edge/ }).click()
  await picker.getByRole('button', { name: /^2\./ }).click()
  await expect(picker).toBeHidden()
  await expect(paper(page).locator('.block-figure figcaption')).toContainText('Fig. 1')

  await add(page, 'Callout')
  await panel(page).getByLabel('Text').fill('Protect the rope at the edge.')
  await expect(paper(page).locator('.callout.warning')).toContainText('Protect the rope at the edge.')

  // Picking a block on the page selects it; moving it changes the order.
  await paper(page).getByText('Setting up').click()
  await expect(panel(page).getByRole('heading', { name: 'Heading' })).toBeVisible()
  await outline(page).getByRole('button', { name: 'Move block down' }).click()
  await expect(outline(page).locator('.outline-item b')).toHaveText(['Paragraph', 'Heading', 'Figure', 'Callout'])
  await page.keyboard.press('Control+z')
  await expect(outline(page).locator('.outline-item b')).toHaveText(['Heading', 'Paragraph', 'Figure', 'Callout'])

  await add(page, 'Method')
  await page.getByRole('dialog', { name: 'Choose a drawing' }).getByRole('button', { name: /3:1 haul over an edge/ }).click()
  await add(page, 'Equipment list')
  await expect(paper(page).getByRole('img', { name: /Figure/ })).toHaveCount(4)
  await expect(paper(page).getByRole('table', { name: 'Equipment' })).toBeVisible()
  await saved(page)
  await shot(page, 'doc-editor')

  // The document opens again after a reload.
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Hauling over an edge')
  await expect(outline(page).locator('.outline-item')).toHaveCount(6)

  // From a figure to its drawing, and back: the figure shows the drawing as it is now.
  await paper(page).locator('.block-figure').click()
  await panel(page).getByRole('button', { name: 'Edit drawing' }).click()
  await expect(page.getByRole('textbox', { name: 'Design title' })).toHaveValue('3:1 haul over an edge')
  // At the step the figure shows.
  await expect(page.getByRole('navigation', { name: 'Method steps' }).locator('.step').nth(1)).toHaveAttribute('aria-current', 'step')
  await page.getByRole('textbox', { name: 'Design title' }).fill('Edge haul')
  await saved(page)
  await page.getByRole('button', { name: 'Back to document' }).click()
  await expect(outline(page).locator('.outline-item').nth(4)).toContainText('Edge haul')

  // Printing shows the page without the editor.
  await page.emulateMedia({ media: 'print' })
  await expect(outline(page)).toBeHidden()
  await expect(paper(page)).toBeVisible()
  await page.emulateMedia({ media: 'screen' })

  // The document file carries its drawings.
  const download = page.waitForEvent('download')
  await page.getByText('Export', { exact: true }).click()
  await page.getByRole('button', { name: 'Document file, with its drawings' }).click()
  const file = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(file.documents).toHaveLength(1)
  expect(file.designs.map((d: { title: string }) => d.title)).toEqual(['Edge haul'])

  expect(errors).toEqual([])
})

test('opens a document file and keeps the drawings it carries', async ({ page }, info) => {
  await withExample(page)
  await newNotice(page)
  await page.getByRole('textbox', { name: 'Document title' }).fill('To share')
  await add(page, 'Method')
  await page.getByRole('dialog', { name: 'Choose a drawing' }).getByRole('button', { name: /3:1 haul over an edge/ }).click()
  await saved(page)
  const download = page.waitForEvent('download')
  await page.getByText('Export', { exact: true }).click()
  await page.getByRole('button', { name: 'Document file, with its drawings' }).click()
  const path = info.outputPath('notice.json')
  await (await download).saveAs(path)

  // Somewhere else: an empty browser opens the file.
  const other = await page.context().browser()!.newPage()
  await other.goto('/')
  await other.getByRole('button', { name: 'Designs' }).click()
  await other.getByLabel('Project file').setInputFiles(path)
  await expect(other.getByRole('textbox', { name: 'Document title' })).toHaveValue('To share')
  await expect(other.locator('article.document').getByRole('img', { name: /Figure/ })).toHaveCount(3)
  await other.close()
})

test('approves a notice, keeps its figures as approved, and updates them on request', async ({ page }) => {
  await withExample(page)
  await newNotice(page)
  await add(page, 'Figure')
  const picker = page.getByRole('dialog', { name: 'Choose a drawing' })
  await picker.getByRole('button', { name: /3:1 haul over an edge/ }).click()
  await picker.getByRole('button', { name: /^1\./ }).click()
  await add(page, 'Revisions')
  await expect(paper(page).locator('.revisions')).toContainText('Not released yet.')
  await page.keyboard.press('Escape')

  const approval = panel(page).getByRole('region', { name: 'Approval' })
  await approval.getByLabel('Approved by').fill('Team lead')
  await approval.getByLabel('What changed').fill('First issue')
  await approval.getByRole('button', { name: 'Approve and release' }).click()
  await expect(approval).toContainText('Approved by Team lead, release 1')
  await expect(paper(page).locator('.doc-head')).toContainText('Approved by Team lead')
  await expect(paper(page).locator('.revisions tbody tr')).toHaveCount(1)
  await expect(paper(page).locator('.revisions')).toContainText('First issue')
  await saved(page)

  // The drawing changes: the approved figure stays as it was, and says so.
  await paper(page).locator('.block-figure').click()
  await expect(panel(page)).toContainText('Shows release 1 of the drawing.')
  await panel(page).getByRole('button', { name: 'Edit drawing' }).click()
  await page.getByRole('textbox', { name: 'Design title' }).fill('Edge haul')
  await saved(page)
  await page.getByRole('button', { name: 'Back to document' }).click()
  await expect(outline(page).locator('.outline-item').first()).toContainText('Changed')
  await expect(outline(page).locator('.outline-item').first()).toContainText('3:1 haul over an edge')
  await expect(paper(page).getByText('Changed since release')).toBeVisible()
  await shot(page, 'approval-changed')

  // Updating it makes a draft, and approving again adds a release.
  await paper(page).locator('.block-figure').click()
  await panel(page).getByRole('button', { name: 'Use the current drawing' }).click()
  await expect(outline(page).locator('.outline-item').first()).toContainText('Edge haul')
  await page.keyboard.press('Escape')
  await expect(approval).toContainText('Draft.')
  await approval.getByLabel('What changed').fill('New anchor')
  await approval.getByRole('button', { name: 'Approve and release' }).click()
  await expect(paper(page).locator('.revisions tbody tr')).toHaveCount(2)
  await expect(approval.locator('.release-list li')).toHaveCount(2)
  await expect(paper(page).getByText('Changed since release')).toBeHidden()
  await shot(page, 'approval-done')
})

test('releases a drawing on its own', async ({ page }) => {
  await withExample(page)
  const dialog = page.getByRole('dialog', { name: 'Release this drawing' })
  await page.getByText('Export', { exact: true }).click()
  await page.getByRole('button', { name: 'Release this drawing…' }).click()
  await dialog.getByLabel('What changed').fill('First issue')
  await dialog.getByRole('button', { name: 'Release as release 1' }).click()
  await expect(dialog).toBeHidden()
  await page.getByText('Export', { exact: true }).click()
  await page.getByRole('button', { name: 'Release this drawing…' }).click()
  await expect(dialog).toContainText('This drawing is unchanged since release 1.')
  await expect(dialog.locator('.release-list')).toContainText('First issue')
  await shot(page, 'release-dialog')
})

test.describe('on a phone', () => {
  const d: Partial<(typeof devices)[string]> = { ...devices['Pixel 7'] }
  delete d.defaultBrowserType
  test.use(d)

  test('edits a notice with one panel at a time', async ({ page }) => {
    await page.goto('/')
    await newNotice(page)
    const dock = page.getByRole('navigation', { name: 'Panels' })
    await dock.getByRole('button', { name: 'Outline' }).tap()
    await add(page, 'Paragraph')
    // Adding closes the outline; tapping the block opens its panel.
    await page.locator('article.document [data-block]').first().tap()
    const drawer = page.getByRole('region', { name: 'Block' })
    await drawer.getByLabel('Text').fill('Typed on a phone.')
    await drawer.getByRole('button', { name: 'Close' }).tap()
    await expect(page.locator('article.document')).toContainText('Typed on a phone.')
    const page_ = (await page.locator('article.document').boundingBox())!
    expect(page_.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    await shot(page, 'doc-phone')
  })
})
