// Run a real-time local browser match against the production build.
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { cpus, release, platform } from 'node:os'
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await preview({
  preview: { host: '127.0.0.1', port: 4189, strictPort: true, open: false },
})
let browser
const dir = 'art/playtests/cove-03'
try {
  await mkdir(dir, { recursive: true })
  browser = await chromium.launch({
    channel: process.env.PW_CHANNEL || 'chrome',
    args: ['--enable-unsafe-swiftshader'],
  })
  const viewport = { width: 1366, height: 768 }
  const page = await browser.newPage({ viewport })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.text().startsWith('Clock ')) console.log(e.text())
  })
  await page.goto('http://127.0.0.1:4189/')
  await page.locator('#play').click()
  await page.keyboard.down('KeyW')
  await page.locator('body[data-phase=playing]').waitFor({ state: 'attached' })
  const sample = page.evaluate(async () => {
    const canvas = document.querySelector('canvas')
    const ctx = canvas.getContext('webgl2')
    const ext = ctx.getExtension('WEBGL_debug_renderer_info')
    const gpu = ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
    const start = performance.now()
    const frames = []
    let last = 0,
      direction = 'KeyW',
      shots = 0,
      minute = -1
    const tap = (code, down) =>
      window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
    while (document.body.dataset.phase === 'playing') {
      const now = await new Promise((resolve) => requestAnimationFrame(resolve))
      if (last) frames.push(now - last)
      last = now
      const sec = (now - start) / 1000
      if (Math.floor(sec / 60) !== minute) {
        minute = Math.floor(sec / 60)
        console.log('Clock ' + document.querySelector('#timer').textContent + ', shots ' + shots)
      }
      if (sec > 600) throw Error('Match took longer than 10 minutes')
      const key = sec < 1.6 ? 'KeyW' : ['KeyD', 'KeyA', 'KeyS', 'KeyW'][Math.floor(sec / 3) % 4]
      if (key !== direction) {
        tap(direction, false)
        tap(key, true)
        direction = key
      }
      if (
        !document.querySelector('#attack').hidden &&
        !document.querySelector('#powers button').disabled
      ) {
        const shot = shots++ % 2 ? 'KeyJ' : 'KeyK'
        tap(shot, true)
        tap(shot, false)
      }
    }
    tap(direction, false)
    const elapsedSeconds = (performance.now() - start) / 1000
    frames.sort((a, b) => a - b)
    const quantile = (p) => +frames[Math.ceil(frames.length * p) - 1].toFixed(2)
    return {
      gpu,
      quality: document.body.dataset.quality,
      renderWidth: canvas.width,
      renderHeight: canvas.height,
      elapsedSeconds,
      frames: frames.length,
      medianMs: quantile(0.5),
      p95Ms: quantile(0.95),
      over16_7ms: frames.filter((t) => t > 16.7).length,
      over33_3ms: frames.filter((t) => t > 33.3).length,
      shotInputs: shots,
    }
  })
  const measurement = await sample
  await page.locator('body[data-phase=finished]').waitFor({ state: 'attached' })
  const report = {
    os: platform() + ' ' + release(),
    cpu: cpus()[0].model,
    browser: browser.version(),
    level: await page.locator('body').getAttribute('data-difficulty'),
    viewport,
    ...measurement,
    results: await page.locator('#results tbody tr').evaluateAll((rows) =>
      rows.map((row) => ({
        player: row.cells[0].textContent,
        points: Number(row.cells[1].textContent),
        hits: Number(row.cells[2].textContent),
      })),
    ),
    errors,
  }
  console.log(JSON.stringify(report))
  await writeFile(dir + '/regulation.json', JSON.stringify(report, null, 2) + '\n')
  await page.screenshot({ path: dir + '/regulation.png' })
  assert.equal(await page.locator('#timer').textContent(), '0:00')
  assert.equal(report.results.length, 4)
  assert.deepEqual(errors, [])
  await page.locator('#primary').click()
  await page.locator('body[data-phase=playing]').waitFor({ state: 'attached' })
  console.log('Rematch reached active play')
} finally {
  await browser?.close()
  await server.close()
}
