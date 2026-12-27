import { expect, test, type Page } from '@playwright/test'

async function quiet(page: Page) {
  await page.goto('/')
  await page.locator('#options').click()
  await page.locator('#mute').check()
  await page.locator('#reduced').check()
  await page.locator('#lite').check()
  await page.locator('#primary').click()
}

test('skippable arrival and settings survive reload', async ({ page }) => {
  await page.goto('/')
  await page.locator('#play').click()
  await expect(page.locator('#skip')).toBeVisible({ timeout: 15000 })
  await page.locator('#skip').click()
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'countdown')
  await page.locator('#pause').click()
  await page.locator('#reduced').check()
  await page.locator('#mute').check()
  await page.reload()
  await expect(page.locator('body')).toHaveAttribute('data-muted', 'true')
  await page.locator('#play').click()
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'countdown', { timeout: 12000 })
  await expect(page.locator('canvas')).toHaveAttribute('data-models', '4')
})

test('failed model is recoverable with retry or a simple avatar', async ({ page }) => {
  await quiet(page)
  const pattern = '**/models/Bruno.glb'
  await page.route(pattern, (r) => r.abort())
  await page.locator('#play').click()
  await expect(page.locator('#fallback')).toBeVisible({ timeout: 15000 })
  await expect(page.locator('canvas')).toHaveAttribute('data-models', '3')
  await page.unroute(pattern)
  await page.locator('#retry').click()
  await expect(page.locator('canvas')).toHaveAttribute('data-models', '4')
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing', { timeout: 12000 })
  await page.reload()
  await page.route(pattern, (r) => r.fulfill({ body: 'corrupt model' }))
  await page.locator('#play').click()
  await page.getByText('Continue', { exact: true }).click()
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing', { timeout: 12000 })
  await expect(page.locator('canvas')).toHaveAttribute('data-models', '3')
})

test('graphics loss freezes play and recovery restores the same snapshot', async ({ page }) => {
  await quiet(page)
  await page.locator('#play').click()
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing', { timeout: 16000 })
  await page.keyboard.down('KeyD')
  await expect
    .poll(async () => Number(await page.locator('.marker').first().getAttribute('data-x')))
    .toBeGreaterThan(0.5)
  const ext = await page.evaluateHandle(() =>
    document.querySelector('canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!,
  )
  await ext.evaluate((e) => e.loseContext())
  await expect(page.locator('#title')).toHaveText('Restoring graphics…')
  await expect(page.locator('#primary')).toBeDisabled()
  const position = await page.locator('.marker').first().getAttribute('data-x')
  const time = await page.locator('#timer').textContent()
  await page.waitForTimeout(1200)
  await ext.evaluate((e) => e.restoreContext())
  await expect(page.locator('#title')).toHaveText('Paused')
  await expect(page.locator('#timer')).toHaveText(time!)
  await expect(page.locator('.marker').first()).toHaveAttribute('data-x', position!)
  await page.locator('#primary').click()
  await expect(page.locator('#timer')).not.toHaveText(time!)
})
