import { expect, test } from '@playwright/test'

test('finds and groups designs, documents and examples', async ({ page }) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: 'Designs' })
  const tab = (name: string) => dialog.getByRole('group', { name: 'Show', exact: true }).getByRole('button', { name })
  const show = async (name: string) => { await page.getByRole('button', { name: 'Designs', exact: true }).click(); await tab(name).click() }
  // A handbook of three chapters, with their drawings.
  await show('Examples')
  await dialog.getByRole('region', { name: 'Notices and handbooks' }).getByRole('button', { name: /^Hauling and lowering Handbook/ }).click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await expect(page.getByText('Saved on this device')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue('Hauling and lowering')

  // Its chapters are under it, numbered and in order.
  await show('Documents')
  const books = dialog.getByRole('list', { name: 'Handbooks' })
  await expect(books.locator('ol .design b')).toHaveText(['13:1 haul over an edge', '22:1 haul with a dropped loop', '3Lowering from a tripod'])
  await books.getByRole('button', { name: 'Chapters', exact: true }).click()
  await expect(books.locator('ol')).toHaveCount(0)
  // A search shows what is folded, marks the words, and counts in every list.
  const search = dialog.getByRole('searchbox')
  await search.fill('LOOP dropped')
  await expect(books.locator('ol .design b')).toHaveText(['22:1 haul with a dropped loop'])
  await expect(books.locator('mark')).toHaveText(['dropped', 'loop'])
  await expect(tab('My designs').locator('.count')).toHaveText('1')
  // Escape empties the field and leaves the dialog open.
  await search.press('Escape')
  await expect(search).toHaveValue('')
  await expect(dialog).toBeVisible()

  // Designs under the documents that show them; the grouping is remembered.
  await tab('My designs').click()
  await dialog.getByLabel('Group by').selectOption('document')
  await expect(dialog.getByRole('region', { name: 'Lowering from a tripod' }).locator('.design')).toHaveCount(1)
  // What is not here may be in another list.
  await search.fill('Lowering from a tripod handbook-that-is-not')
  await expect(dialog.getByRole('status')).toContainText('Nothing here matches')
  await search.fill('')
  await dialog.getByRole('button', { name: 'Close' }).click()
  await page.reload()
  await show('My designs')
  await expect(dialog.getByLabel('Group by')).toHaveValue('document')

  // Enter opens the first one found.
  await search.fill('dropped loop')
  await search.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('textbox', { name: 'Design title' })).toHaveValue(/dropped loop/)
})

test('files designs and documents under topics', async ({ page }) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: 'Designs' })
  const tab = (name: string) => dialog.getByRole('group', { name: 'Show', exact: true }).getByRole('button', { name })
  await page.getByRole('button', { name: 'Designs', exact: true }).click()
  await tab('Examples').click()
  await dialog.getByRole('region', { name: 'Notices and handbooks' }).getByRole('button', { name: /^Hauling and lowering Handbook/ }).click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await expect(page.getByText('Saved on this device')).toBeVisible()
  await page.getByRole('button', { name: 'Designs', exact: true }).click()

  // Copies of examples keep their topic.
  await tab('Documents').click()
  await dialog.getByLabel('Group by').selectOption('topic')
  await expect(dialog.getByRole('region', { name: 'Hauling and lowering' }).locator('.design')).toHaveCount(4)
  // The open handbook and one of its chapters get another; Escape leaves it as it was and the dialog open.
  const file = async (title: string, topic: string) => {
    const row = dialog.locator('.doc-row').filter({ has: page.locator('b', { hasText: title }) })
    await row.getByRole('button', { name: 'Topic…' }).click()
    await row.getByLabel(`Topic of ${title}`).fill(topic)
    await row.getByRole('button', { name: 'Set' }).click()
  }
  await file('Hauling and lowering', 'Winter')
  await file('Lowering from a tripod', ' Shafts ')
  await expect(dialog.getByRole('region', { name: 'Winter' }).locator('.design b')).toHaveText(['Hauling and lowering'])
  await expect(dialog.getByRole('region', { name: 'Shafts' }).locator('.design b')).toHaveText(['Lowering from a tripod'])
  await dialog.getByRole('button', { name: 'Topic…' }).first().click()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('textbox')).toHaveCount(0)
  // A search finds topics.
  await dialog.getByRole('searchbox').fill('shafts')
  await expect(dialog.locator('.design b')).toHaveText(['Lowering from a tripod'])
  await dialog.getByRole('searchbox').fill('')
  await dialog.getByRole('button', { name: 'Close' }).click()

  // It is no edit to undo, and it goes with the exported file.
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  const download = page.waitForEvent('download')
  await page.getByText('Export', { exact: true }).click()
  await page.getByRole('button', { name: 'Document file, with its drawings' }).click()
  const sent = JSON.parse(await (await import('node:fs/promises')).readFile(await (await download).path(), 'utf8'))
  expect(sent.documents.map((d: { topic: string }) => d.topic).sort()).toEqual(['Hauling and lowering', 'Hauling and lowering', 'Shafts', 'Winter'])
  // It is still there after a new start, though the open document saves itself.
  await page.reload()
  await page.getByRole('button', { name: 'Designs', exact: true }).click()
  await tab('Documents').click()
  await expect(dialog.getByRole('region', { name: 'Winter' })).toBeVisible()
})

test('finds a drawing for a figure', async ({ page }) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: 'Designs' })
  await page.getByRole('button', { name: 'Designs', exact: true }).click()
  await dialog.getByRole('button', { name: 'Examples' }).click()
  await dialog.getByRole('region', { name: 'Notices and handbooks' }).getByRole('button', { name: /^Hauling and lowering Handbook/ }).click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await expect(page.getByText('Saved on this device')).toBeVisible()
  await page.getByRole('button', { name: 'Designs', exact: true }).click()
  await dialog.getByRole('button', { name: 'Documents' }).click()
  await dialog.getByRole('button', { name: 'New notice' }).click()
  await page.getByRole('button', { name: /^Add block/ }).click()
  await page.getByRole('group', { name: 'Block types' }).getByRole('button', { name: 'Figure', exact: true }).click()
  const picker = page.getByRole('dialog', { name: 'Choose a drawing' })
  await picker.getByRole('searchbox', { name: 'Find a drawing' }).fill('tripod')
  await expect(picker.locator('.design')).toHaveCount(1)
})
