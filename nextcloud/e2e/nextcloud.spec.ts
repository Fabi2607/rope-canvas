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
  const question = b.page.getByRole('dialog', { name: 'Changed by somebody else' })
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

test('a document is saved with its drawings, and each user has a library of their own', async ({ browser }) => {
  const { page, errors } = await as(browser, 'anna')
  await page.goto('/index.php/apps/ropecanvas/')
  await page.getByRole('button', { name: 'Designs' }).click()
  const designs = page.getByRole('dialog', { name: 'Designs' })
  await designs.getByRole('button', { name: 'Documents' }).click()
  await designs.getByRole('button', { name: 'New notice' }).click()
  await page.getByLabel('Document title').fill('Notice 1')
  await save(page)
  const dialog = page.getByRole('dialog', { name: 'Save to Nextcloud' })
  await dialog.getByLabel('Folder').fill(`/${FOLDER}/Notices/2026`)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(bar(page).getByRole('status')).toHaveText('Saved in Nextcloud')
  const names = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))
  expect(names).toContain('rope-canvas-nextcloud-anna')

  const ben = await as(browser, 'ben')
  await ben.page.goto(`/index.php/apps/ropecanvas/?file=${encodeURIComponent(`/${FOLDER}/Notices/2026/Notice 1.ropecanvas.json`)}`)
  await expect(ben.page.getByLabel('Document title')).toHaveValue('Notice 1')
  expect([...errors, ...ben.errors]).toEqual([])
})

test('says so when a file is gone', async ({ browser }) => {
  const { page } = await as(browser, 'ben')
  await page.goto('/index.php/apps/ropecanvas/?file=/nothing.ropecanvas.json')
  await expect(page.getByText('This file is no longer in Nextcloud.')).toBeVisible()
})
