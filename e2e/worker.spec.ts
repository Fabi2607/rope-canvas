import { expect, test } from '@playwright/test'

test('reckons forces beside the page, also offline', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: /Haul$/ }).last().click()
  const started = page.waitForEvent('worker')
  await page.getByRole('button', { name: 'Simulation', exact: true }).click()
  expect((await started).url()).toContain('worker')
  const panel = page.getByRole('complementary', { name: 'Simulation' })
  await expect(panel).toContainText('190 kg hang in the system')
  await expect(panel).toHaveAttribute('aria-busy', 'false')
  // The worker itself reckons: it was not given up for the page.
  expect(page.workers()).toHaveLength(1)
})
