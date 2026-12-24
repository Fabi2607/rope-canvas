import { devices, expect, test } from '@playwright/test'

test('shows the forces in a haul, and follows what is entered', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Haul$/ }).last().click()
  await page.getByRole('button', { name: 'Simulation', exact: true }).click()
  const panel = page.getByRole('complementary', { name: 'Simulation' })
  await expect(panel).toContainText('190 kg hang in the system')
  const row = (name: string) => panel.getByRole('row').filter({ hasText: name })
  // 190 kg are 1.86 kN. The team holds less than a third of it, as friction helps.
  await expect(row('Rope').last()).toContainText('1.9 kN')
  await expect(row('Rescuer, hauling')).toContainText('0.56 kN')
  await expect(page.locator('.forces .pull')).toHaveCount(3)

  await page.locator('#figure [data-item="stretcher"]').click({ position: { x: 6, y: 60 } })
  await panel.getByLabel('Weight (kg)').fill('210')
  await panel.getByRole('button', { name: 'Overview' }).click()
  await expect(panel).toContainText('300 kg hang in the system')
  await expect(row('Rope').last()).toContainText('2.9 kN')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(panel).toContainText('190 kg hang in the system')

  // The view changes nothing in the drawing.
  await page.locator('#figure [data-item="stretcher"]').click({ position: { x: 6, y: 60 } })
  await page.locator('#figure').focus().catch(() => undefined)
  await page.keyboard.press('Delete')
  await page.getByRole('button', { name: 'Draw', exact: true }).click()
  await expect(page.locator('#figure [data-item="stretcher"]')).toHaveCount(1)
  await expect(page.locator('.forces')).toHaveCount(0)
})

test('pulls on a haul and shows it near where it starts', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Haul$/ }).last().click()
  await page.getByRole('button', { name: 'Simulation', exact: true }).click()
  const panel = page.getByRole('complementary', { name: 'Simulation' }), stretcher = page.locator('#figure [data-item="stretcher"]')
  const before = (await stretcher.boundingBox())!
  await panel.getByRole('button', { name: 'Rescuer, hauling 1' }).first().click()
  await panel.getByLabel('Pulls with (kN)').fill('1.5')
  await panel.getByRole('button', { name: 'Overview' }).click()
  await expect(panel.getByRole('status')).toContainText('Loads set off')
  // What is left over would set the stretcher and its attendant moving.
  await expect(panel.getByRole('row').filter({ hasText: 'Stretcher with bridle' })).toContainText('m/s²')
  await expect(page.locator('.forces .moves')).toHaveCount(2)
  // The forces go with the drawing: as it is, or under load.
  const written = () => page.locator('.forces .tag').evaluateAll((all) => all.map((t) => t.getAttribute('transform')).join())
  const hanging = await written()
  await panel.getByLabel('Show the system under load').uncheck()
  expect(await written()).not.toBe(hanging)
  await panel.getByLabel('Show the system under load').check()
  expect(await written()).toBe(hanging)
  expect(Math.abs((await stretcher.boundingBox())!.y - before.y)).toBeLessThan(40)
  // Letting go leaves it to the progress capture.
  await panel.getByRole('button', { name: 'Rescuer, hauling 1' }).first().click()
  await panel.getByLabel('Pulls with (kN)').fill('0')
  await panel.getByRole('button', { name: 'Overview' }).click()
  await expect(panel.getByRole('status')).toContainText('Held by a progress capture')
  await expect(page.locator('.forces .moves')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Hold instead' }).click()
  await expect(panel.getByRole('status')).toHaveCount(0)
  // Put in the other way round, the capture does not hold the load when the team lets go.
  await page.locator('#figure [data-item="capture"]').click()
  await panel.getByLabel('Lets the rope run').selectOption('start')
  await panel.getByRole('button', { name: 'Overview' }).click()
  await panel.getByRole('button', { name: 'Rescuer, hauling 1' }).first().click()
  await panel.getByLabel('Pulls with (kN)').fill('0')
  await panel.getByRole('button', { name: 'Overview' }).click()
  await expect(panel.getByRole('status')).toContainText('Loads set off')
})

test('explains the method', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Simulation', exact: true }).click()
  await page.getByRole('button', { name: 'How it works' }).click()
  const help = page.getByRole('dialog', { name: 'How the simulation works' })
  await expect(help.getByRole('row', { name: 'Pulley 90 %' })).toBeVisible()
  await expect(help.getByRole('heading', { name: 'The mathematics in short' })).toBeAttached()
  await help.getByRole('heading', { name: 'What is left out' }).scrollIntoViewIfNeeded()
  await expect(help).toContainText('Falls, jerks and swinging')
  await page.keyboard.press('Escape')
  await expect(help).toHaveCount(0)
  await page.getByRole('button', { name: 'How it works' }).click()
  await help.getByRole('button', { name: 'Close' }).click()
  await expect(help).toHaveCount(0)
})

test('shows the forces in a notice', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Designs' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Examples' }).click()
  await dialog.getByRole('searchbox').fill('tripod')
  await dialog.locator('.design').filter({ hasText: /Lowering from a tripod(?! on)/ }).first().click()
  await page.getByRole('button', { name: 'Edit a copy' }).click()
  const paper = page.locator('.document'), forces = paper.locator('.forces')
  await expect(paper.locator('.method')).toBeVisible()
  await expect(forces).toHaveCount(0)
  await paper.locator('.method').click({ position: { x: 5, y: 5 } })
  await page.getByLabel('Forces').selectOption('On the system under load')
  await expect(forces).toHaveCount(2)
  await expect(paper).toContainText('Forces are estimated for a system at rest, with 90 kg in it.')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(forces).toHaveCount(0)
})

test.describe('on a phone', () => {
  const like: Partial<(typeof devices)[string]> = { ...devices['Pixel 7'] }
  delete like.defaultBrowserType
  test.use(like)
  test('opens the loads over the canvas', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Simulation', exact: true }).tap()
    await expect(page.getByRole('banner').getByRole('button', { name: 'Undo' })).toBeInViewport({ ratio: 1 })
    await page.getByRole('navigation', { name: 'Panels' }).getByRole('button', { name: 'Simulation' }).tap()
    await expect(page.getByRole('region', { name: 'Simulation' })).toContainText('hang in the system')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  })
})

test('takes the stretch of a rope as its label gives it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Haul$/ }).last().click()
  await page.getByRole('button', { name: 'Simulation', exact: true }).click()
  const panel = page.getByRole('complementary', { name: 'Simulation' }), field = panel.getByLabel('Static elongation (%)'), kind = panel.getByLabel('Kind of rope')
  await panel.getByRole('row').filter({ hasText: '%' }).last().getByRole('button').click()
  await expect(field).toHaveAttribute('placeholder', '3.5')
  await kind.selectOption('Low stretch, polyester sheath')
  await expect(field).toHaveValue('2.5')
  await expect(panel).toContainText('2.8 % at 1 kN')
  // Typed as it is on the label, digit by digit.
  await field.fill('')
  await field.pressSequentially('1.85')
  await expect(field).toHaveValue('1.85')
  await expect(kind).toHaveValue('')
  // The label of a dynamic rope means something else.
  await kind.selectOption('Dynamic')
  await expect(field).toHaveValue('8')
  await expect(panel.getByLabel('Dynamic rope')).toBeChecked()
  await panel.getByLabel('Dynamic rope').uncheck()
  await expect(field).toHaveValue('8')
  await expect(panel).toContainText('9.1 % at 1 kN')
  // The same choice while drawing.
  await page.getByRole('button', { name: 'Draw', exact: true }).click()
  const drawn = page.getByRole('complementary', { name: 'Properties' }).getByLabel('Kind of rope')
  await expect(drawn).toHaveValue('')
  // Cord and webbing are drawn as such, too.
  const thickness = page.getByRole('complementary', { name: 'Properties' }).getByLabel('Thickness')
  for (const [name, weight] of [['Dyneema cord, 5 mm', 'cord'], ['Webbing, Dyneema', 'tape'], ['Aramid cord, 5.5 mm', 'cord']]) {
    await drawn.selectOption(name)
    await expect(drawn).toHaveValue(name)
    await expect(thickness).toHaveValue(weight)
  }
  await drawn.selectOption('Accessory cord')
  await page.getByRole('button', { name: 'Simulation', exact: true }).click()
  await expect(kind).toHaveValue('Accessory cord')
})
