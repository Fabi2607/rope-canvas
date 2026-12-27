import { expect, test, type Browser, type Page } from '@playwright/test'

const URL = 'http://localhost:8088'
const auth = (user: string) => ({ Authorization: `Basic ${Buffer.from(`${user}:rope-canvas-${user}`).toString('base64')}`, 'OCS-APIRequest': 'true' })
const dav = (user: string, path: string) => `${URL}/remote.php/dav/files/${user}/${path.split('/').map(encodeURIComponent).join('/')}`

/** Signed in as this user, in a browser of their own; `errors` collects what the page complains about. */
async function as(browser: Browser, user: string): Promise<{ page: Page; errors: string[] }> {
  const page = await (await browser.newContext()).newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (/Content.Security.Policy/i.test(m.text())) errors.push(m.text()) })
  await page.goto('/index.php/login')
  await page.locator('input[name=user]').fill(user)
  await page.locator('input[name=password]').fill(`rope-canvas-${user}`)
  await page.locator('button[type=submit]').first().click()
  await page.waitForURL((u) => !u.pathname.includes('login'))
  return { page, errors }
}
const bar = (p: Page) => p.getByRole('region', { name: 'Nextcloud' })
const title = (p: Page) => p.getByLabel('Design title')
const open = async (p: Page, path: string) => {
  await p.goto(`/index.php/apps/ropecanvas/?file=${encodeURIComponent(path)}`)
  await expect(bar(p).getByRole('status')).toHaveText('Saved in Nextcloud')
}
const save = (p: Page) => bar(p).getByRole('button', { name: 'Save to Nextcloud' }).click()
const saved = async (user: string, path: string) => (await fetch(dav(user, path), { headers: auth(user) })).json() as Promise<{ design: { title: string } }>

const FOLDER = `Rescue ${Date.now()}`

// Later tests use what earlier ones saved.
test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  // A folder of Anna's that Ben may change.
  expect((await fetch(dav('anna', FOLDER), { method: 'MKCOL', headers: auth('anna') })).status).toBe(201)
  const r = await fetch(`${URL}/ocs/v2.php/apps/files_sharing/api/v1/shares?format=json`, { method: 'POST', headers: { ...auth('anna'), 'Content-Type': 'application/json' }, body: JSON.stringify({ path: `/${FOLDER}`, shareType: 0, shareWith: 'ben', permissions: 15 }) })
  expect(r.status).toBe(200)
})

test.afterAll(async () => { await fetch(dav('anna', FOLDER), { method: 'DELETE', headers: auth('anna') }) })

test('a new drawing from Files is saved there, opens from there, and keeps its forces', async ({ browser }) => {
  const { page, errors } = await as(browser, 'anna')
  await page.goto(`/index.php/apps/files/?dir=/${encodeURIComponent(FOLDER)}`)
  await page.getByRole('button', { name: 'New', exact: true }).first().click()
  await page.getByRole('menuitem', { name: 'New rope drawing' }).click()
  await expect(bar(page)).toContainText('Not in Nextcloud yet')
  await title(page).fill('Tripod: Höhle')
  await save(page)
  const dialog = page.getByRole('dialog', { name: 'Save to Nextcloud' })
  await expect(dialog.getByLabel('Name')).toHaveValue('Tripod Höhle')
  await expect(dialog.getByLabel('Folder')).toHaveValue(`/${FOLDER}`)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(bar(page).getByRole('status')).toHaveText('Saved in Nextcloud')
  expect((await saved('anna', `${FOLDER}/Tripod Höhle.ropecanvas.json`)).design.title).toBe('Tripod: Höhle')

  // Saving again goes to the same file.
  await title(page).fill('Tripod 2')
  await expect(bar(page).getByRole('status')).toHaveText('Changed since saved in Nextcloud')
  await save(page)
  await expect(bar(page).getByRole('status')).toHaveText('Saved in Nextcloud')
  expect((await saved('anna', `${FOLDER}/Tripod Höhle.ropecanvas.json`)).design.title).toBe('Tripod 2')

  // The way back, and a click on the file.
  await bar(page).getByRole('link', { name: 'Files' }).click()
  await page.getByRole('button', { name: 'Open in RopeCanvas: Tripod Höhle.ropecanvas.json' }).click()
  await expect(title(page)).toHaveValue('Tripod 2')

  // Nextcloud lets the worker that reckons the forces start.
  const worker = page.waitForEvent('worker')
  await page.getByRole('button', { name: 'Simulation', exact: true }).click()
  await worker
  expect(errors).toEqual([])
})

test('changes of others are brought in, and nothing is lost when both changed', async ({ browser }) => {
  const [a, b] = await Promise.all([as(browser, 'anna'), as(browser, 'ben')])
  const file = `/${FOLDER}/Tripod Höhle.ropecanvas.json`
  await open(a.page, file)
  await open(b.page, file)
  await expect(title(b.page)).toHaveValue('Tripod 2')

  // Only Ben changed it: Anna gets his when she opens it.
  await title(b.page).fill('From Ben')
  await save(b.page)
  await expect(bar(b.page).getByRole('status')).toHaveText('Saved in Nextcloud')
  await expect.poll(async () => (await saved('ben', file.slice(1))).design.title).toBe('From Ben')
  await open(a.page, file)
  await expect(title(a.page)).toHaveValue('From Ben')

  // Both changed it: Anna saves first, and Ben is asked.
  await title(a.page).fill('Anna again')
  await save(a.page)
  await expect.poll(async () => (await saved('anna', file.slice(1))).design.title).toBe('Anna again')
  await title(b.page).fill('Ben again')
  await save(b.page)
  const question = b.page.getByRole('dialog', { name: 'Changed on both sides' })
  await expect(question).toContainText('Anna again')
  await question.getByRole('button', { name: 'Cancel' }).click()
  await expect(bar(b.page).getByRole('status')).toHaveText('Changed since saved in Nextcloud')
  expect((await saved('ben', file.slice(1))).design.title).toBe('Anna again')

  await save(b.page)
  await question.getByRole('button', { name: 'Import' }).click()
  await expect(bar(b.page).getByRole('status')).toHaveText('Saved in Nextcloud')
  await expect(title(b.page)).toHaveValue('Ben again')
  expect((await saved('ben', file.slice(1))).design.title).toBe('Ben again')
  expect((await saved('anna', `${FOLDER}/Tripod Höhle (other version).ropecanvas.json`)).design.title).toBe('Anna again (imported)')
  expect([...a.errors, ...b.errors]).toEqual([])
})

const HANDBOOK = `${FOLDER}/Handbooks/2026/Our handbook`
/** The names of the files in a folder, and of its folders. */
const names = async (user: string, path: string): Promise<string[]> => {
  const text = await (await fetch(dav(user, path), { method: 'PROPFIND', headers: { ...auth(user), Depth: '1' } })).text()
  return [...text.matchAll(/<d:href>([^<]*)<\/d:href>/g)].slice(1).map((m) => decodeURIComponent(m[1]).replace(/\/$/, '').split('/').pop()!).sort()
}
const docTitle = (p: Page) => p.getByLabel('Document title')
const chapterTitle = async (user: string, file: string) => ((await (await fetch(dav(user, `${HANDBOOK}/chapters/${file}`), { headers: auth(user) })).json()) as { documents: { title: { en: string } }[] }).documents[0].title.en
/** The paths of the files that the page writes while it does something. */
async function writes(page: Page, job: () => Promise<void>): Promise<string[]> {
  const out: string[] = []
  const note = (r: { method: () => string; url: () => string }) => { if (r.method() === 'PUT') out.push(decodeURIComponent(r.url()).split('/Our handbook/')[1]) }
  page.on('request', note)
  await job()
  page.off('request', note)
  return out
}

test('a handbook is saved as a folder, and each user has a library of their own', async ({ browser }) => {
  const { page, errors } = await as(browser, 'anna')
  await page.goto('/index.php/apps/ropecanvas/')
  await page.getByRole('button', { name: 'Designs', exact: true }).click()
  const designs = page.getByRole('dialog', { name: 'Designs' })
  await designs.getByRole('button', { name: 'Examples' }).click()
  await designs.getByRole('region', { name: 'Hauling and lowering' }).getByRole('button', { name: /^Hauling and lowering Handbook/ }).click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await docTitle(page).fill('Our handbook')
  await save(page)
  const dialog = page.getByRole('dialog', { name: 'Save to Nextcloud' })
  await expect(dialog).toContainText('a file for each chapter')
  await dialog.getByLabel('Folder').fill(`/${FOLDER}/Handbooks/2026`)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(bar(page).getByRole('status')).toHaveText('Saved in Nextcloud')
  expect(await names('anna', HANDBOOK)).toEqual(expect.arrayContaining(['chapters', 'drawings', 'handbook.ropecanvas.json']))
  expect((await names('anna', `${HANDBOOK}/chapters`)).length).toBeGreaterThan(1)
  expect(await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))).toContain('rope-canvas-nextcloud-anna')

  // Only what changed is written.
  await docTitle(page).fill('Our second handbook')
  await expect(bar(page).getByRole('status')).toHaveText('Changed since saved in Nextcloud')
  expect(await writes(page, async () => { await save(page); await expect(bar(page).getByRole('status')).toHaveText('Saved in Nextcloud') })).toEqual(['handbook.ropecanvas.json'])

  // Ben opens it with a click in Files, and the way back leads to its folder.
  const ben = await as(browser, 'ben')
  await ben.page.goto(`/index.php/apps/files/?dir=/${encodeURIComponent(HANDBOOK)}`)
  await ben.page.getByRole('button', { name: 'Open in RopeCanvas: handbook.ropecanvas.json' }).click()
  await expect(docTitle(ben.page)).toHaveValue('Our second handbook')
  await expect(bar(ben.page).getByRole('status')).toHaveText('Saved in Nextcloud')
  await expect(bar(ben.page).getByRole('link', { name: 'Files' })).toHaveAttribute('href', new RegExp(`${encodeURIComponent('/Our handbook')}$`))
  expect([...errors, ...ben.errors]).toEqual([])
})

test('two people work on chapters of one handbook', async ({ browser }) => {
  const [a, b] = await Promise.all([as(browser, 'anna'), as(browser, 'ben')])
  const [one, two] = await names('anna', `${HANDBOOK}/chapters`)
  // A click on a chapter's file opens that chapter, as part of its handbook.
  await Promise.all([open(a.page, `/${HANDBOOK}/chapters/${one}`), open(b.page, `/${HANDBOOK}/chapters/${two}`)])
  const old = await chapterTitle('anna', two)
  await expect(docTitle(b.page)).toHaveValue(old)
  await docTitle(a.page).fill('One by Anna')
  expect(await writes(a.page, async () => { await save(a.page); await expect(bar(a.page).getByRole('status')).toHaveText('Saved in Nextcloud') })).toEqual([`chapters/${one}`])

  // Different chapters: both changes stay, without a question.
  await docTitle(b.page).fill('Two by Ben')
  await expect(bar(b.page).getByRole('status')).toHaveText('Changed since saved in Nextcloud')
  expect(await writes(b.page, async () => { await save(b.page); await expect(bar(b.page).getByRole('status')).toHaveText('Saved in Nextcloud') })).toEqual([`chapters/${two}`])
  await expect(docTitle(b.page)).toHaveValue('Two by Ben')
  expect([await chapterTitle('anna', one), await chapterTitle('anna', two)]).toEqual(['One by Anna', 'Two by Ben'])

  // The same chapter: Anna is asked, and nothing is written until she answers.
  await open(a.page, `/${HANDBOOK}/chapters/${two}`)
  await expect(docTitle(a.page)).toHaveValue('Two by Ben')
  await docTitle(b.page).fill('Ben once more')
  await save(b.page)
  await expect.poll(() => chapterTitle('anna', two)).toBe('Ben once more')
  await docTitle(a.page).fill('Two by Anna')
  await save(a.page)
  const question = a.page.getByRole('dialog', { name: 'Changed on both sides' })
  await expect(question).toContainText('Ben once more')
  await question.getByRole('button', { name: 'Cancel' }).click()
  await expect(bar(a.page).getByRole('status')).toHaveText('Changed since saved in Nextcloud')
  expect(await chapterTitle('anna', two)).toBe('Ben once more')
  await expect(docTitle(a.page)).toHaveValue('Two by Anna')
  expect([...a.errors, ...b.errors]).toEqual([])
})

test('a file that changes while a handbook is being saved is not written over', async ({ browser }) => {
  const { page, errors } = await as(browser, 'ben')
  const [one] = await names('ben', `${HANDBOOK}/chapters`)
  await open(page, `/${HANDBOOK}/chapters/${one}`)
  await docTitle(page).fill('One by Ben')
  // Somebody else's version arrives after everything was read, just before ours is written.
  let turn = 0
  await page.route((u) => decodeURIComponent(u.pathname).endsWith(one), async (route) => {
    if (route.request().method() === 'PUT' && turn++ === 0) {
      const now = await (await fetch(dav('anna', `${HANDBOOK}/chapters/${one}`), { headers: auth('anna') })).json() as { documents: { title: { en: string } }[] }
      now.documents[0].title.en = 'One in between'
      await fetch(dav('anna', `${HANDBOOK}/chapters/${one}`), { method: 'PUT', headers: auth('anna'), body: JSON.stringify(now) })
    }
    await route.continue()
  })
  await save(page)
  await expect(page.getByRole('dialog', { name: 'Changed on both sides' })).toContainText('One in between')
  expect(await chapterTitle('anna', one)).toBe('One in between')
  expect(errors).toEqual([])
})

test('a first save that was interrupted goes on with the next one', async ({ browser }) => {
  const { page, errors } = await as(browser, 'anna')
  await page.goto('/index.php/apps/ropecanvas/')
  await page.getByRole('button', { name: 'Designs', exact: true }).click()
  const designs = page.getByRole('dialog', { name: 'Designs' })
  await designs.getByRole('button', { name: 'Examples' }).click()
  await designs.getByRole('region', { name: 'Hauling and lowering' }).getByRole('button', { name: /^Hauling and lowering Handbook/ }).click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  await docTitle(page).fill('Interrupted')
  // The network goes when the chapters are there and the handbook itself is not.
  await page.route((u) => u.pathname.endsWith('/handbook.ropecanvas.json'), (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue()))
  await save(page)
  const dialog = page.getByRole('dialog', { name: 'Save to Nextcloud' })
  await dialog.getByLabel('Folder').fill(`/${FOLDER}`)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Nextcloud cannot be reached')
  expect(await names('anna', `${FOLDER}/Interrupted`)).toEqual(['chapters', 'drawings'])
  // Again from the dialog, which is still open, and then after a new start.
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Nextcloud cannot be reached')
  await page.unrouteAll()
  await page.reload()
  await expect(bar(page).getByRole('status')).toHaveText('Changed since saved in Nextcloud')
  await save(page)
  await expect(bar(page).getByRole('status')).toHaveText('Saved in Nextcloud')
  expect(await names('anna', `${FOLDER}/Interrupted`)).toEqual(['chapters', 'drawings', 'handbook.ropecanvas.json'])
  expect(errors).toEqual([])
})

test('says so when a file is gone', async ({ browser }) => {
  const { page } = await as(browser, 'ben')
  await page.goto('/index.php/apps/ropecanvas/?file=/nothing.ropecanvas.json')
  await expect(page.getByText('This file is no longer in Nextcloud.')).toBeVisible()
})
