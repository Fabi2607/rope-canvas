import { expect, test } from '@playwright/test'
import { CASES } from '../src/cases'
import { OWN } from '../src/examples/own'
import { toFile } from '../src/model/file-format'
import { PETZL_PULLEYS } from '../src/model/petzl-pulleys'

test('opens every reference case from its project file and shows its sheet', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  for (const c of CASES) {
    await page.getByRole('button', { name: 'Designs' }).click()
    await page.getByLabel('Project file').setInputFiles({ name: 'case.json', mimeType: 'application/json', buffer: Buffer.from(toFile(c.design)) })
    await expect(page.getByRole('textbox', { name: 'Design title' })).toHaveValue(c.design.title)
    await page.getByRole('button', { name: 'Sheet', exact: true }).click()
    await expect(page.getByRole('img', { name: /Figure/ })).toHaveCount(c.design.steps.length)
    await page.getByRole('button', { name: 'Draw', exact: true }).click()
    await expect(page.locator('[data-item]')).toHaveCount(c.design.steps[0].items.length)
  }
  expect(errors).toEqual([])
})

test('switches between generic and vendor versions, keeping the rope', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'New design' }).click()
  const box = (await page.locator('#figure').boundingBox())!
  const library = page.getByRole('complementary', { name: 'Symbol library' })
  await library.getByLabel('Version').selectOption('Petzl products')
  await library.getByRole('button', { name: 'Petzl STOP' }).click()
  await page.mouse.click(box.x + 400, box.y + 250)
  const stop = page.locator('[data-model="petzl-stop"]')
  await expect(stop).toHaveCount(1)

  const b = (await stop.boundingBox())!
  await page.keyboard.press('r')
  await page.mouse.click(box.x + 400, box.y + 120)
  await page.mouse.click(b.x + b.width * 0.7, b.y + b.height * 0.27)
  await page.mouse.click(box.x + 440, box.y + 480)
  await page.keyboard.press('Enter')
  const rope = page.locator('[data-kind="rope"]')
  const before = await rope.getAttribute('d')
  expect(before).toContain('A')

  await page.keyboard.press('Escape')
  await page.mouse.click(b.x + 5, b.y + b.height * 0.4)
  const version = page.getByRole('complementary', { name: 'Properties' }).getByLabel('Version')
  await expect(page.getByText('0°', { exact: true })).toBeVisible()
  await version.selectOption('Generic bobbin descender')
  await expect(stop).toHaveCount(0)
  const generic = await rope.getAttribute('d')
  expect(generic).toContain('A')
  expect(generic).not.toBe(before)
  await version.selectOption('Petzl STOP')
  expect(await rope.getAttribute('d')).toBe(before)
})

test('runs a rope around a Petzl pulley and keeps it on the generic one', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Designs' }).click()
  await page.getByRole('button', { name: 'New design' }).click()
  const box = (await page.locator('#figure').boundingBox())!
  const library = page.getByRole('complementary', { name: 'Symbol library' })
  await library.getByLabel('Version').selectOption('Petzl products')
  await library.getByRole('button', { name: 'Petzl RESCUE M' }).click()
  await page.mouse.click(box.x + 400, box.y + 250)
  const pulley = page.locator('[data-model="petzl-rescue-m"]')
  await expect(pulley).toHaveCount(1)

  // The axle is at the origin of the pulley's box: click on the sheave just below it.
  const [x0, y0, x1, y1] = PETZL_PULLEYS.find((p) => p.id === 'petzl-rescue-m')!.box
  const at = (x: number, y: number) => [b.x + (b.width * (x - x0)) / (x1 - x0), b.y + (b.height * (y - y0)) / (y1 - y0)] as const
  const b = (await pulley.boundingBox())!
  await page.keyboard.press('r')
  await page.mouse.click(box.x + 330, box.y + 480)
  await page.mouse.click(...at(0, 7))
  await page.mouse.click(box.x + 470, box.y + 480)
  await page.keyboard.press('Enter')
  const rope = page.locator('[data-kind="rope"]')
  const before = await rope.getAttribute('d')
  expect(before).toContain('A')

  await page.keyboard.press('Escape')
  // The axle, between the two strands.
  await page.mouse.click(...at(0, 0))
  const version = page.getByRole('complementary', { name: 'Properties' }).getByLabel('Version')
  await version.selectOption('Generic pulley')
  await expect(pulley).toHaveCount(0)
  expect(await rope.getAttribute('d')).toContain('A')
  await version.selectOption('Petzl RESCUE M')
  expect(await rope.getAttribute('d')).toBe(before)
})

test('opens examples as own copies, offline', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await context.setOffline(true)
  await page.reload()
  const dialog = page.getByRole('dialog', { name: 'Designs' })
  const examples = async () => {
    await page.getByRole('button', { name: 'Designs' }).click()
    await dialog.getByRole('button', { name: 'Examples' }).click()
  }
  await examples()
  // Drawings, apart from the documents above them.
  const drawings = dialog.locator('section:not([aria-label="Notices and handbooks"]) .design')
  await expect(drawings).toHaveCount(CASES.length + OWN.length + 1)
  await dialog.getByLabel('Find an example').fill('counterweight')
  await expect(drawings).toHaveCount(1)
  await drawings.click()
  await expect(dialog).toBeHidden()
  const title = page.getByRole('textbox', { name: 'Design title' })
  await expect(title).toHaveValue('Opening steps of a counterweight haul')
  await title.fill('My own haul')
  await expect(page.getByText('Saved on this device')).toBeVisible()

  // The example is unchanged, and the copy is among the user's designs.
  await examples()
  await expect(dialog.getByRole('button', { name: /Opening steps of a counterweight haul/ })).toHaveCount(1)
  await dialog.getByRole('button', { name: 'My designs' }).click()
  await expect(dialog.getByRole('button', { name: /My own haul/ })).toHaveCount(1)
})
