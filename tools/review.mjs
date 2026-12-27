import { chromium } from '@playwright/test'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const dir = 'art/playtests/cove-03/'
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (e) => {
    if (e.type() === 'error') console.error(e.text())
  })
  await page.goto('http://127.0.0.1:5173/')
  for (const [width, height] of [
    [1366, 768],
    [640, 360],
    [360, 640],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await page.screenshot({ path: dir + 'home-' + width + '.png' })
  }
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.locator('input[value=hard]').check()
  await page.locator('input[name=athlete][value="3"]').check()
  await page.locator('#play').click()
  await page.locator('#skip').waitFor()
  await page.waitForTimeout(600)
  await page.screenshot({ path: dir + 'intro.png' })
  await page.locator('body[data-phase="playing"]').waitFor({ state: 'attached' })
  await page.screenshot({ path: dir + 'court.png' })
  await page.goto('http://127.0.0.1:5173/tests/display.html')
  await page.locator('body[data-ready]').waitFor({ state: 'attached' })
  await page.screenshot({ path: dir + 'powers.png' })
} finally {
  await browser.close()
}
