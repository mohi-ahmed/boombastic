import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
await mkdir('public/portraits', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1750, height: 1100 } })
  page.on('pageerror', (e) => console.error(e))
  for (const mode of [
    'Rafi',
    'Bruno',
    'Zara',
    'Maya',
    'front',
    'side',
    'back',
    'lineup',
    'poses',
  ]) {
    await page.goto('http://127.0.0.1:5173/tests/studio.html?' + mode)
    if (/^[A-Z]/.test(mode)) {
      const data = await page
        .locator('body[data-ready] canvas')
        .evaluate((canvas) => canvas.toDataURL().split(',')[1])
      await writeFile('public/portraits/' + mode + '.png', Buffer.from(data, 'base64'))
      continue
    }
    await page
      .locator('body[data-ready] canvas')
      .screenshot({ path: 'art/playtests/cove-03/' + mode + '.png' })
  }
} finally {
  await browser.close()
}
