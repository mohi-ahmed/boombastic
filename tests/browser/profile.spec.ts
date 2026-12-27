import { test, expect } from '@playwright/test'

for (const [width, height] of [
  [1366, 768],
  [844, 390],
]) {
  test('sample local frame times at ' + width, async ({ page, browser }, info) => {
    test.setTimeout(90000)
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await page.locator('#play').click()
    await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing', { timeout: 30000 })
    await page.keyboard.down('KeyD')
    const profile = await page.evaluate(async () => {
      const gl = document.querySelector('canvas')!.getContext('webgl2')!
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
      const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
      let prev = await frame()
      const times: number[] = []
      while (times.length < 60) {
        const now = await frame()
        times.push(now - prev)
        prev = now
      }
      times.sort((a, b) => a - b)
      const percentile = (p: number) => +times[Math.ceil(times.length * p) - 1].toFixed(2)
      return {
        gpu,
        quality: document.body.dataset.quality,
        median: percentile(0.5),
        p95: percentile(0.95),
        overBudget: times.filter((v) => v > (innerWidth < 1000 ? 33.3 : 16.7)).length,
        times,
      }
    })
    const data = { browser: browser.version(), width, height, ...profile }
    await info.attach('frames.json', {
      body: JSON.stringify(data),
      contentType: 'application/json',
    })
    console.log(JSON.stringify({ ...data, times: profile.times.length }))
  })
}
