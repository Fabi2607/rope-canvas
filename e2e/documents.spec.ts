import { readFileSync } from 'node:fs'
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

  // There it is changed and sent back. It builds on the state sent, so it updates the notice open here, and the editor
  // does not save the old one over it.
  await other.getByRole('textbox', { name: 'Document title' }).fill('Shared and changed')
  await expect(other.getByText('Saved on this device')).toBeVisible()
  const back = other.waitForEvent('download')
  await other.getByText('Export', { exact: true }).click()
  await other.getByRole('button', { name: 'Document file, with its drawings' }).click()
  const returned = info.outputPath('returned.json')
  await (await back).saveAs(returned)
  await other.close()
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByLabel('Project file').setInputFiles(returned)
  await expect(page.getByText('Imported: 1 updated, 1 unchanged.')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Shared and changed')
  await saved(page)
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Shared and changed')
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

test('translates a drawing and prints its sheet in German', async ({ page }) => {
  await withExample(page)
  const lang = page.getByRole('group', { name: 'Language' })
  await lang.getByRole('button', { name: 'German' }).click()
  const panel = page.getByRole('complementary', { name: 'Translation' })
  await expect(panel).toContainText('still to translate')
  await panel.getByRole('textbox', { name: 'Title: 3:1 haul over an edge' }).fill('3:1-Flaschenzug über eine Kante')
  await panel.getByRole('textbox', { name: 'Words in the drawing: Progress capture' }).fill('Rücklaufsperre')
  await expect(page.locator('#figure text', { hasText: 'Rücklaufsperre' }).first()).toBeAttached()
  await saved(page)

  await page.getByRole('button', { name: 'Sheet', exact: true }).click()
  const sheet = page.locator('article.document')
  await expect(sheet.locator('h1')).toHaveText('3:1-Flaschenzug über eine Kante')
  await expect(sheet.getByRole('table', { name: 'Ausrüstung' })).toContainText('Seilrolle')
  // Words not translated yet show the original, marked on screen.
  await expect(sheet.locator('.untranslated', { hasText: 'Rig the system' })).toBeVisible()
  await shot(page, 'sheet-de')

  await lang.getByRole('button', { name: 'English' }).click()
  await expect(sheet.locator('h1')).toHaveText('3:1 haul over an edge')
  await expect(sheet.locator('.untranslated')).toHaveCount(0)
})

test('translates a notice beside its original', async ({ page }) => {
  await withExample(page)
  await newNotice(page)
  await page.getByRole('textbox', { name: 'Document title' }).fill('Hauling over an edge')
  await add(page, 'Heading')
  await panel(page).getByLabel('Text').fill('Setting up')
  await add(page, 'Figure')
  const picker = page.getByRole('dialog', { name: 'Choose a drawing' })
  await picker.getByRole('button', { name: /3:1 haul over an edge/ }).click()
  await picker.getByRole('button', { name: /^1\./ }).click()

  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'German' }).click()
  await expect(outline(page).locator('.outline-item').first()).toContainText('To translate')
  await page.getByRole('textbox', { name: 'Document title' }).fill('Aufziehen über eine Kante')
  await paper(page).getByText('Setting up').click()
  await expect(panel(page).locator('.original')).toHaveText('Setting up')
  await panel(page).getByLabel('Text, German').fill('Aufbau')
  await expect(paper(page).locator('.heading')).toHaveText('Aufbau')
  await expect(outline(page).locator('.outline-item').first()).not.toContainText('To translate')
  await expect(paper(page).locator('.doc-head h1')).toHaveText('Aufziehen über eine Kante')
  await shot(page, 'notice-de-editor')

  // The drawing's words are translated in the drawing editor, opened in German.
  await paper(page).locator('.block-figure').click()
  await panel(page).getByRole('button', { name: 'Translate the drawing' }).click()
  await expect(page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'German' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('complementary', { name: 'Translation' }).getByRole('textbox', { name: 'Title: Rig the system' }).fill('System aufbauen')
  await saved(page)
  await page.getByRole('button', { name: 'Back to document' }).click()
  await expect(paper(page).locator('.block-figure figcaption')).toContainText('System aufbauen')

  // Back in English, the original shows.
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'English' }).click()
  await expect(paper(page).locator('.heading')).toHaveText('Setting up')
  await expect(paper(page).locator('.block-figure figcaption')).toContainText('Rig the system')
})

test('puts notices together as the chapters of a handbook', async ({ page }) => {
  await withExample(page)
  const picker = page.getByRole('dialog', { name: 'Choose a drawing' })
  // Two notices, each with a figure.
  for (const [title, step] of [['Rigging', '1'], ['Hauling', '2']]) {
    await newNotice(page)
    await page.getByRole('textbox', { name: 'Document title' }).fill(title)
    await add(page, 'Figure')
    await picker.getByRole('button', { name: /3:1 haul over an edge/ }).click()
    await picker.getByRole('button', { name: new RegExp(`^${step}\\.`) }).click()
    await saved(page)
  }

  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'Documents' }).click()
  await page.getByRole('button', { name: 'New handbook' }).click()
  await page.getByRole('textbox', { name: 'Document title' }).fill('Rescue handbook')
  await add(page, 'Contents')
  const notices = page.getByRole('dialog', { name: 'Choose a notice' })
  for (const title of ['Rigging', 'Hauling']) {
    await add(page, 'Chapter')
    await notices.getByRole('button', { name: new RegExp(`^${title}`) }).click()
  }
  await add(page, 'Paragraph')
  await panel(page).getByLabel('Text').fill('Haul as shown in ')
  await panel(page).getByLabel('Cross-reference').selectOption({ label: 'Fig. 2.1: Haul' })
  await add(page, 'Equipment list')
  await add(page, 'Glossary')
  await panel(page).getByLabel('Term').fill('Progress capture')
  await panel(page).getByLabel('Meaning').fill('Holds the load while the haul resets.')
  await panel(page).getByRole('button', { name: 'Done' }).click()

  await expect(paper(page).locator('h2.chapter')).toHaveText(['1Rigging', '2Hauling'])
  await expect(paper(page).locator('.block-figure figcaption b')).toHaveText(['Fig. 1.1', 'Fig. 2.1'])
  await expect(paper(page).locator('.paragraph .xref')).toHaveText('Fig. 2.1')
  // The contents run over pages entry by entry: its parts are read together.
  await expect(paper(page).locator('.contents li').filter({ hasText: 'Hauling' })).not.toHaveCount(0)
  await expect(paper(page).locator('.parts th.where').first()).toHaveText('Chapters')
  await expect(paper(page).getByRole('table', { name: 'Equipment' })).toContainText('1, 2')
  await expect(paper(page).locator('.glossary dt')).toHaveText('Progress capture')
  // Each chapter starts a page.
  await expect.poll(() => paper(page).locator('.paper').count()).toBeGreaterThanOrEqual(3)
  await expect(panel(page).getByRole('region', { name: 'Approval' })).toContainText('Not approved yet: “Rigging”, “Hauling”')
  await saved(page)
  await shot(page, 'handbook')
  if (SHOTS) { await page.emulateMedia({ media: 'print' }); await page.pdf({ path: `${SHOTS}/handbook.pdf`, preferCSSPageSize: true, printBackground: true }); await page.emulateMedia({ media: 'screen' }) }

  // Moving a chapter renumbers it, and the cross-reference follows.
  await outline(page).locator('.outline-item').nth(2).click()
  await outline(page).getByRole('button', { name: 'Move block up' }).click()
  await expect(paper(page).locator('h2.chapter')).toHaveText(['1Hauling', '2Rigging'])
  await expect(paper(page).locator('.paragraph .xref')).toHaveText('Fig. 1.1')

  // A chapter opens its notice.
  await panel(page).getByRole('button', { name: 'Open the notice' }).click()
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Hauling')
})

test('divides a handbook into parts and modules, each optional', async ({ page }) => {
  await withExample(page)
  await newNotice(page)
  await page.getByRole('textbox', { name: 'Document title' }).fill('Rigging')
  await saved(page)
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'Documents' }).click()
  await page.getByRole('button', { name: 'New handbook' }).click()
  await add(page, 'Contents')
  const chapter = async () => {
    await add(page, 'Chapter')
    await page.getByRole('dialog', { name: 'Choose a notice' }).getByRole('button', { name: /^Rigging/ }).click()
  }
  const numbers = paper(page).locator('h2.division .division-no, h2.chapter .chapter-no')
  // A module without a part.
  await add(page, 'Module')
  await panel(page).getByLabel('Title').fill('Horizontal')
  await chapter()
  await expect(numbers).toHaveText(['Module 1', '1.1'])
  // A chapter can stand after the module.
  await chapter()
  await panel(page).getByLabel('Stands after the module, not in it').check()
  await expect(numbers).toHaveText(['Module 1', '1.1', '2'])
  // A part with a number of its own, before the module.
  await outline(page).locator('.outline-item').first().click()
  await add(page, 'Part')
  await panel(page).getByLabel('Title').fill('Specialist training')
  await panel(page).getByLabel('Number').fill('III')
  await expect(numbers).toHaveText(['Part III', 'Module 1', '1.1', '2'])
  await expect(paper(page).locator('.contents li.part')).toContainText('Part IIISpecialist training')
  await expect(paper(page).locator('.contents li.module')).toContainText('Module 1Horizontal')
  // The handbook says how its numbers are written.
  await panel(page).getByRole('button', { name: 'Done' }).click()
  await panel(page).getByLabel('Module numbers').fill('H{n:00}')
  await panel(page).getByLabel('Chapter numbers').fill('{module}-{x}')
  await expect(panel(page).getByRole('alert')).toHaveText('This can hold {n}, {part}, {module}.')
  await panel(page).getByLabel('Chapter numbers').fill('{module}-{n}')
  await expect(panel(page).getByRole('alert')).toHaveCount(0)
  await expect(panel(page)).toContainText('Module H01, Chapter H01-1, Fig. H01-1.1')
  await expect(numbers).toHaveText(['Part III', 'Module H01', 'H01-1', '2'])
  await outline(page).locator('.outline-item').nth(3).click()
  await panel(page).getByLabel('Number').fill('0')
  await expect(numbers).toHaveText(['Part III', 'Module H01', 'H01-0', '2'])
  await panel(page).getByLabel('Number').fill('')
  // A part without a module.
  await outline(page).locator('.outline-item').nth(2).click()
  await outline(page).getByRole('button', { name: 'Delete' }).click()
  await expect(numbers).toHaveText(['Part III', '1', '2'])
  await saved(page)
  await page.reload()
  await expect(numbers).toHaveText(['Part III', '1', '2'])
})

test('opens the example handbook as a copy of its own, in either language', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Saved on this device')).toBeAttached()
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'Examples' }).click()
  const docs = page.getByRole('region', { name: 'Hauling and lowering' })
  await docs.getByRole('button', { name: /^Hauling and lowering\s*Handbook, 3 chapters/ }).click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()

  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Hauling and lowering')
  await expect(paper(page).locator('h2.chapter')).toHaveText(['13:1 haul over an edge', '22:1 haul with a dropped loop', '3Lowering from a tripod'])
  await expect(paper(page).locator('.paragraph .xref')).toHaveText(['Chapter 1', 'Chapter 3', 'Fig. 1.1', 'Fig. 1.2–1.3', 'Fig. 1.4'])
  await expect(paper(page).locator('.glossary dt').first()).toHaveText('Descender')

  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'German' }).click()
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Ziehen und Ablassen')
  await expect(paper(page).locator('h2.chapter').first()).toHaveText('13:1-Flaschenzug über eine Kante')
  await expect(paper(page).locator('.paragraph .xref').first()).toHaveText('Kapitel 1')
  await expect(paper(page).locator('.glossary dt').first()).toHaveText('Abseilgerät')
  await expect(paper(page).locator('.forces')).toContainText('0,56 kN')
  await expect(paper(page).locator('.untranslated')).toHaveCount(0)
  await expect(paper(page).locator('.parts.index').getByRole('table', { name: 'Ausrüstung' })).toContainText('Seilrolle mit Rücklaufsperre')
  await saved(page)
  await shot(page, 'example-handbook-de')
  if (SHOTS) { await page.emulateMedia({ media: 'print' }); await page.pdf({ path: `${SHOTS}/example-handbook-de.pdf`, preferCSSPageSize: true, printBackground: true }); await page.emulateMedia({ media: 'screen' }) }

  // The copy is stored with its chapters and drawings.
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'Documents' }).click()
  await expect(page.getByRole('dialog', { name: 'Designs' }).locator('.doc-list .design b')).toContainText(['Hauling and lowering', '3:1 haul over an edge', '2:1 haul with a dropped loop', 'Lowering from a tripod'])
})

/** Opens a saved web page on its own, with no network, and returns its pages. */
async function openAlone(browser: import('@playwright/test').Browser, html: string) {
  const context = await browser.newContext({ offline: true })
  const alone = await context.newPage()
  const requests: string[] = []
  alone.on('request', (r) => { if (!r.url().startsWith('data:') && r.url() !== 'about:blank') requests.push(r.url()) })
  await alone.setContent(html, { waitUntil: 'load' })
  return { alone, context, requests }
}

test('saves a document and a sheet as web pages that stand alone', async ({ page, browser }) => {
  await page.goto('/')
  await expect(page.getByText('Saved on this device')).toBeAttached()
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'Examples' }).click()
  await page.getByRole('region', { name: 'Hauling and lowering' }).getByRole('button', { name: /^Hauling and lowering\s*Handbook/ }).click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'German' }).click()
  // Its pages come once the forces in its figures are known.
  await expect(paper(page).locator('h2.chapter').first()).toBeVisible()
  const pages = await paper(page).locator('.paper').count()

  await page.getByText('Export', { exact: true }).click()
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Web page \(HTML\)/ }).click()])
  expect(file.suggestedFilename()).toBe('ziehen-und-ablassen-de.html')
  const html = await readFile((await file.path())!, 'utf8')
  expect(html).not.toMatch(/<script/i)
  expect(html).toContain('<title>Ziehen und Ablassen</title>')
  expect(html).toContain('font/woff2')
  expect(html.split('</style>')[1]).not.toMatch(/pickable|untranslated/)

  const { alone, context, requests } = await openAlone(browser, html)
  await expect(alone.locator('.paper')).toHaveCount(pages)
  await expect(alone.locator('h2.chapter').first()).toHaveText('13:1-Flaschenzug über eine Kante')
  await expect(alone.locator('.paragraph .xref').first()).toHaveText('Kapitel 1')
  await expect(alone.locator('.contents li').last()).toContainText(/\d$/)
  expect(await alone.evaluate(() => document.fonts.check('600 12pt Barlow'))).toBe(true)
  // Contents entries and cross-references lead to their place in the page, without a script.
  const entry = alone.locator('.contents li.level-1 a').last(), chapter = alone.locator('h2.chapter').last()
  await expect(chapter).not.toBeInViewport()
  await entry.click()
  await expect(chapter).toBeInViewport()
  await alone.locator('.paragraph a.xref').first().click()
  await expect(alone.locator('h2.chapter').first()).toBeInViewport()
  expect(requests).toEqual([])
  if (SHOTS) {
    await alone.screenshot({ path: `${SHOTS}/html-export.png` })
    await alone.emulateMedia({ media: 'print' })
    await alone.pdf({ path: `${SHOTS}/html-export.pdf`, preferCSSPageSize: true, printBackground: true })
  }
  await context.close()

  // A design's sheet saves the same way.
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'My designs' }).click()
  await page.getByRole('dialog', { name: 'Designs' }).getByRole('button', { name: /^3:1 haul over an edge/ }).first().click()
  await page.getByRole('button', { name: 'Sheet' }).click()
  const [sheet] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save as a web page' }).click()])
  expect(sheet.suggestedFilename()).toBe('3-1-haul-over-an-edge.html')
  const sheetHtml = await readFile((await sheet.path())!, 'utf8')
  const other = await openAlone(browser, sheetHtml)
  await expect(other.alone.locator('.paper').first()).toContainText('Rig the system')
  await expect(other.alone.locator('.paper svg[role="img"]')).toHaveCount(3)
  await other.context.close()
})

test('writes bold and italic text, by keyboard and by button', async ({ page }) => {
  await withExample(page)
  await newNotice(page)
  await add(page, 'Paragraph')
  const text = panel(page).getByRole('textbox', { name: 'Text' })
  await text.fill('Do not let go')
  await text.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(3, 6))
  await text.press('ControlOrMeta+b')
  await expect(text).toHaveValue('Do **not** let go')
  await expect(paper(page).locator('.paragraph strong')).toHaveText('not')
  // The word is still selected, so the button takes it from there; the same again takes the bold off.
  await panel(page).getByRole('button', { name: 'Italic' }).click()
  await expect(paper(page).locator('.paragraph em strong')).toHaveText('not')
  await expect(text).toBeFocused()
  await text.press('ControlOrMeta+b')
  await expect(text).toHaveValue('Do *not* let go')
  await expect(outline(page).locator('.outline-item').first()).toContainText('Do not let go')
})

test('links web addresses, and sets how deep the contents go', async ({ page }) => {
  await withExample(page)
  await newNotice(page)
  await add(page, 'Contents')
  await add(page, 'Heading')
  await panel(page).getByRole('textbox', { name: 'Text' }).fill('Setting up')
  await panel(page).getByLabel('Level').selectOption('1')
  await add(page, 'Heading')
  await panel(page).getByRole('textbox', { name: 'Text' }).fill('Anchors')
  await panel(page).getByLabel('Level').selectOption('2')
  await add(page, 'Paragraph')
  await panel(page).getByRole('textbox', { name: 'Text' }).fill('See www.example.org/a and [the manual](https://example.org/m).')
  const links = paper(page).locator('.paragraph a.link')
  await expect(links).toHaveText(['www.example.org/a', 'the manual'])
  await expect(links.first()).toHaveAttribute('href', 'https://www.example.org/a')

  const entries = paper(page).locator('.contents li')
  await expect(entries).toHaveCount(2)
  // While editing, a click on an entry picks the contents rather than leading away.
  await entries.first().click()
  await panel(page).getByLabel('Lists').selectOption({ label: 'Sections' })
  await expect(entries).toHaveCount(1)
  expect(new URL(page.url()).hash).toBe('')
  await saved(page)
  await page.reload()
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'Documents' }).click()
  await page.getByRole('button', { name: /^Untitled notice/ }).first().click()
  await expect(entries).toHaveCount(1)
})

test('outlines the picked chapter on all its pages without drawing the document anew', async ({ page }) => {
  await withExample(page)
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'Examples' }).click()
  await page.getByRole('region', { name: 'Hauling and lowering' }).getByRole('button', { name: /^Hauling and lowering\s*Handbook/ }).click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await expect(paper(page).locator('h2.chapter').first()).toBeVisible()
  await saved(page)
  // The copy can be edited a moment after it opens: that draws its pages once more, late on a slow machine.
  await expect(paper(page).locator('.piece.pickable').first()).toBeVisible()
  await page.evaluate(() => {
    const w = window as unknown as { changes: number }
    w.changes = 0
    new MutationObserver((all) => { w.changes += all.length }).observe(document.querySelector('article.document')!, { subtree: true, childList: true, attributes: true, characterData: true })
  })
  const color = (at: number) => paper(page).locator('h2.chapter').nth(at).evaluate((h) => getComputedStyle(h.closest('.piece')!).outlineColor)
  const plain = await color(1)
  await outline(page).locator('.outline-item').filter({ hasText: /^Chapter/ }).first().click()
  await shot(page, 'picked-chapter')
  await expect.poll(() => color(0)).not.toBe(plain)
  expect(await color(1)).toBe(plain)
  // A block inside the chapter is outlined with it.
  expect(await paper(page).locator('.piece.inside').first().evaluate((x) => getComputedStyle(x).outlineColor)).toBe(await color(0))
  expect(await page.evaluate(() => (window as unknown as { changes: number }).changes)).toBe(0)
})

test('runs a long table over pages under its header, and keeps headings with their text', async ({ page }) => {
  const en = (t: string) => ({ en: t })
  const long = 'Check every strand by hand and by eye, from one end to the other. '
  const doc = {
    id: 'long', kind: 'notice', title: en('Inspection'), languages: ['en'], updated: 1,
    meta: { author: '', revision: '', status: 'draft', approvedBy: '', validFrom: '', organisation: '' },
    blocks: [
      { type: 'table', id: 't', rows: [[en('No'), en('Part'), en('What to do')], ...Array.from({ length: 60 }, (_, i) => [en(`${i + 1}`), en(i % 7 ? 'Rope' : 'Connector with a locking gate'), en(long.repeat(1 + (i % 3)))])] },
      // Whatever room is left, one of these pairs of headings comes to the foot of a page.
      ...Array.from({ length: 24 }, (_, i) => [
        { type: 'heading', id: `a${i}`, level: 1, text: en(`Section ${i}`) }, { type: 'heading', id: `b${i}`, level: 2, text: en('General') },
        { type: 'paragraph', id: `p${i}`, text: en(long.repeat(3 + (i % 4))) },
      ]).flat(),
    ],
  }
  await withExample(page)
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByLabel('Project file').setInputFiles({ name: 'long.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'ropecanvas', version: 11, documents: [doc], designs: [], releases: [], pictures: [] })) })
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Inspection')
  await expect(page.locator('.repeated').first()).toBeVisible()
  const pages = await page.locator('.page.paper').evaluateAll((all) => all.map((p) => {
    const box = p.getBoundingClientRect(), mm = box.width / 210
    const pieces = [...p.querySelectorAll('.piece')], last = pieces[pieces.length - 1]
    return {
      heads: p.querySelectorAll('thead').length, rows: p.querySelectorAll('.doc-table td').length > 0,
      foot: (box.bottom - last.getBoundingClientRect().bottom) / mm, endsWithHeading: !!last.querySelector('.heading'),
      columns: [...p.querySelectorAll('.doc-table tr')].map((r) => [...r.children].map((c) => Math.round((c.getBoundingClientRect().left - box.left) / mm)).join()),
    }
  }))
  expect(pages.length).toBeGreaterThan(4)
  for (const p of pages) {
    expect(p.heads).toBe(p.rows ? 1 : 0)
    // The page margin stays clear, with the header shown again counted.
    expect(p.foot).toBeGreaterThan(13.5)
    expect(p.endsWithHeading).toBe(false)
  }
  expect(new Set(pages.flatMap((p) => p.columns)).size).toBe(1)
  // The header shown again stands right above the row under it.
  const gap = await page.locator('.repeated').first().evaluate((h) => h.nextElementSibling!.getBoundingClientRect().top - h.getBoundingClientRect().bottom)
  expect(Math.abs(gap)).toBeLessThan(1)
  await shot(page, 'long-table')
})

test('writes a chapter with a photo, lists and facts, and keeps the photo through a reload and a file', async ({ page }, info) => {
  await withExample(page)
  await newNotice(page)
  await add(page, 'Facts')
  await panel(page).getByRole('textbox', { name: 'Label' }).fill('Module')
  await panel(page).getByRole('textbox', { name: 'Value' }).fill('H03-1')
  await panel(page).getByRole('button', { name: 'Add a fact' }).click()
  await panel(page).getByRole('textbox', { name: 'Label' }).nth(1).fill('As of')
  await panel(page).getByRole('textbox', { name: 'Value' }).nth(1).fill('3 November 2024')

  await add(page, 'List')
  await panel(page).getByRole('textbox', { name: 'Point 1' }).fill('At least four rescuers:')
  await panel(page).getByRole('button', { name: 'Add a point' }).click()
  await panel(page).getByRole('textbox', { name: 'Point 2' }).fill('one in the shaft')
  await panel(page).getByRole('button', { name: 'Move point 2 in' }).click()
  await panel(page).getByRole('button', { name: 'Add a point' }).click()
  await panel(page).getByRole('textbox', { name: 'Point 3' }).fill('two at the top')
  await panel(page).getByRole('button', { name: 'Add a point' }).click()
  await panel(page).getByRole('textbox', { name: 'Point 4' }).fill('Enough rope')
  await panel(page).getByRole('button', { name: 'Move point 4 out' }).click()

  // A photo, scaled down and stored on this device.
  await add(page, 'Picture')
  const photo = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 3000; c.height = 2000
    const g = c.getContext('2d')!; g.fillStyle = '#7a6a55'; g.fillRect(0, 0, 3000, 2000); g.fillStyle = '#2a5'; g.fillRect(800, 500, 900, 900)
    return c.toDataURL('image/png').split(',')[1]
  })
  await panel(page).getByLabel('Picture file').setInputFiles({ name: 'tree.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') })
  await expect(panel(page).getByText('2000 × 1333 pixels')).toBeVisible()
  // A second picture stands beside the first, in the same figure.
  const second = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 800; c.height = 1200
    const g = c.getContext('2d')!; g.fillStyle = '#556'; g.fillRect(0, 0, 800, 1200)
    return c.toDataURL('image/png').split(',')[1]
  })
  await panel(page).getByLabel('Picture file').setInputFiles({ name: 'rock.png', mimeType: 'image/png', buffer: Buffer.from(second, 'base64') })
  await expect(panel(page).getByText('800 × 1200 pixels')).toBeVisible()
  await panel(page).getByRole('textbox', { name: 'Caption' }).fill('A thick tree as an anchor')
  await panel(page).getByRole('textbox', { name: 'Picture by' }).fill('A. N. Other')
  await panel(page).getByLabel('Width').selectOption('Half')

  const check = async () => {
    await expect(paper(page).locator('.facts dt')).toHaveText(['Module', 'As of'])
    await expect(paper(page).locator('ul.doc-list > li')).toHaveCount(2)
    await expect(paper(page).locator('ul.doc-list > li').first().locator('li')).toHaveText(['one in the shaft', 'two at the top'])
    const img = paper(page).locator('.block-picture.half img')
    await expect(img).toHaveCount(2)
    await expect(img.first()).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
    await expect(img.first()).toHaveAttribute('alt', 'A thick tree as an anchor (1)')
    // Side by side, equally high.
    const [a, b] = await Promise.all([img.first().boundingBox(), img.last().boundingBox()])
    expect(Math.abs(a!.height - b!.height)).toBeLessThan(1.5)
    expect(b!.x).toBeGreaterThan(a!.x + a!.width)
    await expect(paper(page).locator('.block-picture figcaption')).toHaveText('Fig. 1 A thick tree as an anchor (Picture: A. N. Other)')
  }
  await check()
  await saved(page)
  await shot(page, 'picture-list-facts')
  await page.reload()
  await check()

  // The project file carries the photo; opened elsewhere it shows.
  const download = page.waitForEvent('download')
  await page.getByText('Export', { exact: true }).click()
  await page.getByRole('button', { name: 'Document file, with its drawings' }).click()
  const path = info.outputPath('chapter.json')
  await (await download).saveAs(path)
  const text = readFileSync(path, 'utf8')
  expect(JSON.parse(text).pictures).toHaveLength(2)
  const other = await page.context().browser()!.newPage()
  await other.goto('/')
  await other.getByRole('button', { name: 'Designs' }).click()
  await other.getByLabel('Project file').setInputFiles(path)
  await expect(other.locator('article.document .block-picture img')).toHaveCount(2)
  await expect(other.locator('article.document .block-picture img').first()).toHaveAttribute('src', /^data:image\/jpeg/)
  await other.close()
})

test('lays a handbook out in another style, one from a content pack among them', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Saved on this device')).toBeAttached()
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'Content', exact: true }).click()
  await page.getByLabel('Content pack file').setInputFiles('e2e/fixtures/test-content.ropecanvas-pack.json')
  await expect(page.getByRole('listitem', { name: 'Test content' })).toBeVisible()
  await page.getByRole('button', { name: 'Examples' }).click()
  await page.getByRole('region', { name: 'Hauling and lowering' }).getByRole('button', { name: /^Hauling and lowering\s*Handbook/ }).click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  const style = panel(page).getByLabel('Style')
  await expect(style.locator('option')).toContainText(['RopeCanvas', 'Classic', 'Team'])

  await style.selectOption('Classic')
  await expect(paper(page)).toHaveClass(/style-classic/)
  await expect(paper(page).locator('h1')).toHaveCSS('font-family', /Georgia/)

  await style.selectOption('Team')
  await expect(paper(page)).toHaveClass(/style-team-test--team/)
  const h1 = paper(page).locator('h1')
  await expect(h1).toHaveCSS('color', 'rgb(42, 111, 151)')
  const px = async (l: import('@playwright/test').Locator, prop: string) => parseFloat(await l.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop))
  // The title is on the handbook's front cover, larger than a notice's.
  expect(await px(h1, 'font-size')).toBeCloseTo((37 * 96) / 72, 2)
  await expect(paper(page).locator('.paragraph').first()).toHaveCSS('font-family', /Arial/)
  await expect(paper(page).locator('.cover-head')).toHaveCSS('border-top-style', 'none')
  await expect(paper(page).locator('.chapter-no').first()).toHaveCSS('color', 'rgb(42, 111, 151)')
  await expect(paper(page).locator('.block-figure figcaption').first()).toHaveCSS('color', 'rgb(42, 111, 151)')
  // The pack's margins: 20 mm at the top, 15 mm at the right.
  const first = paper(page).locator('.paper').first()
  expect(await px(first, 'padding-top')).toBeCloseTo((20 * 96) / 25.4, 1)
  expect(await px(first, 'padding-right')).toBeCloseTo((15 * 96) / 25.4, 1)
  // The logo at the top right of the cover, larger than on a notice, with its clear zone below.
  const row = first.locator('.cover-top.right')
  expect(await px(row.locator('img'), 'height')).toBeCloseTo((24 * 96) / 25.4, 1)
  // The organisation shares the top row; a cover picture with its credit goes under it.
  await panel(page).getByLabel('Organisation').fill('Rescue team North')
  await expect(row.locator('.organisation')).toHaveText('Rescue team North')
  await panel(page).getByLabel('Cover picture file').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: await paper(page).locator('figure').first().screenshot() })
  await panel(page).getByLabel('Cover picture by').fill('A. Member')
  await expect(first.locator('.cover-picture figcaption')).toHaveText('Picture: A. Member')
  expect(await px(first.locator('.cover-picture'), 'height')).toBeCloseTo((150 * 96) / 25.4, 1)
  const pages = await paper(page).locator('.paper').count()
  await expect(paper(page).locator('.backdrop svg')).toHaveCount(pages)
  // Every page still fits: nothing runs past the bottom margin.
  for (const p of await paper(page).locator('.paper').all()) {
    const box = (await p.boundingBox())!
    const last = await p.evaluate((el) => Math.max(...[...el.querySelectorAll('[data-piece]')].map((x) => x.getBoundingClientRect().bottom)))
    expect(last).toBeLessThanOrEqual(box.y + box.height - (20 * 96) / 25.4 + 1)
  }
  await saved(page)
  await shot(page, 'style-team')

  // The style is kept with the document, and so is the cover.
  await page.reload()
  await expect(paper(page)).toHaveClass(/style-team-test--team/)
  await expect(paper(page).locator('.cover-picture img')).toBeVisible()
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

test('puts pictures into the cells of a table', async ({ page }) => {
  await page.goto("./")
  await newNotice(page)
  await add(page, 'Table')
  const cell = (r: number, c: number) => panel(page).getByRole('textbox', { name: `Row ${r}, column ${c}` })
  await cell(1, 1).fill('Symbol')
  await cell(1, 2).fill('Meaning')
  await cell(2, 2).fill('Entrance\nof the cave')
  await cell(2, 1).click()
  const symbol = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 200
    const g = c.getContext('2d')!; g.fillStyle = '#245'; g.fillRect(0, 0, 400, 200)
    return c.toDataURL('image/png').split(',')[1]
  })
  await panel(page).getByLabel('Picture file').setInputFiles({ name: 'symbol.png', mimeType: 'image/png', buffer: Buffer.from(symbol, 'base64') })
  const img = paper(page).locator('.doc-table tbody td').first().locator('img')
  await expect(img).toHaveAttribute('alt', 'Entrance\nof the cave')
  const width = async () => (await img.boundingBox())!.width
  const medium = await width()
  expect(medium).toBeGreaterThan(30)
  await panel(page).getByLabel('Size of the pictures').selectOption('small')
  await expect.poll(width).toBeLessThan(medium * 0.7)
  await saved(page)
  await page.reload()
  await expect(img).toBeVisible()
  // The picture goes with its row.
  await paper(page).locator('.doc-table').click()
  await panel(page).getByRole('button', { name: 'Remove last row' }).click()
  await expect(paper(page).locator('.doc-table img')).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(img).toBeVisible()
})
