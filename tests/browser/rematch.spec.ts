import { expect, test } from '@playwright/test'

test('four regulation matches reuse GPU resources and discard held input at rematch', async ({
  page,
}, info) => {
  test.setTimeout(180000)
  await page.addInitScript(() => {
    // Supply deterministic timestamps only from the test page. No changes to the game clock,
    // rules or bundle. Omit GPU submissions for the intermediate offscreen frames.
    const real = window.requestAnimationFrame.bind(window)
    const cancel = window.cancelAnimationFrame.bind(window)
    const ext = WebGL2RenderingContext.prototype
    let buffers = 0,
      programs = 0
    const createBuffer = ext.createBuffer,
      createProgram = ext.createProgram
    ext.createBuffer = function () {
      buffers++
      return createBuffer.call(this)
    }
    ext.createProgram = function () {
      programs++
      return createProgram.call(this)
    }
    let fast = false,
      token = 0
    const frames = new Map<number, FrameRequestCallback>()
    window.requestAnimationFrame = (fn) => {
      if (!fast) return real(fn)
      frames.set(--token, fn)
      return token
    }
    window.cancelAnimationFrame = (id) => {
      if (id < 0) frames.delete(id)
      else cancel(id)
    }
    document.addEventListener(
      'click',
      (e) => {
        if (
          e.target instanceof Element &&
          e.target.closest('#play,#primary') &&
          ['home', 'finished'].includes(document.body.dataset.phase!)
        )
          fast = true
      },
      true,
    )
    window.addEventListener('play-round', () => {
      const elements = ext.drawElements,
        arrays = ext.drawArrays
      const frame = (time: number) => {
        const callbacks = [...frames.values()]
        frames.clear()
        callbacks.forEach((f) => f(time))
      }
      try {
        const start = performance.now() + 3200
        frame(start)
        frame(start + 10)
        const elementsAtStart = [...document.querySelectorAll('.score b')].map(
          (el) => el.textContent,
        )
        document.body.dataset.initial = JSON.stringify([
          document.querySelector('#timer')!.textContent,
          ...elementsAtStart,
        ])
        ext.drawElements = () => {}
        ext.drawArrays = () => {}
        for (let i = 1; i < 1500; i++) {
          frame(start + 10 + 200 * i)
          if (i === 3)
            document.body.dataset.steering = (
              document.querySelector('.marker') as HTMLElement
            ).dataset.x
        }
        ext.drawElements = elements
        ext.drawArrays = arrays
        frame(start + 300010)
        frame(start + 300210)
        document.body.dataset.allocations = JSON.stringify({ buffers, programs })
      } finally {
        ext.drawElements = elements
        ext.drawArrays = arrays
        fast = false
      }
    })
  })
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  let downloads = 0
  page.on('request', (req) => {
    if (req.url().endsWith('.glb')) downloads++
  })
  await page.goto('/')
  await page.locator('#options').click()
  await page.locator('#mute').check()
  await page.locator('#reduced').check()
  await page.locator('#primary').click()
  let allocated = ''
  for (let i = 0; i < 4; i++) {
    await page.locator(i === 0 ? '#play' : '#primary').click()
    await expect(page.locator('body')).toHaveAttribute('data-phase', 'countdown', {
      timeout: 15000,
    })
    if (i === 0) await page.keyboard.down('KeyD')
    await page.evaluate(() => window.dispatchEvent(new Event('play-round')))
    await expect(page.locator('body')).toHaveAttribute('data-phase', 'finished')
    await expect(page.locator('#timer')).toHaveText('0:00')
    expect(await page.locator('body').getAttribute('data-initial')).toBe(
      JSON.stringify(['5:00', '0', '0', '0', '0']),
    )
    await expect(page.locator('#results tbody tr')).toHaveCount(4)
    const points = (await page.locator('#results tbody tr td:nth-child(2)').allTextContents()).map(
      Number,
    )
    expect(points).toEqual([...points].sort((a, b) => b - a))
    expect(points[0]).toBeGreaterThan(0)
    const usage = await page.locator('body').getAttribute('data-allocations')
    if (i === 0) {
      await page.screenshot({ path: info.outputPath('results.png') })
      allocated = usage!
    } else {
      expect(usage).toBe(allocated)
      // Held D from the first game must not survive the results screen.
      expect(await page.locator('body').getAttribute('data-steering')).toBe('0.00')
    }
  }
  console.log('GPU allocations after warmup and three rematches', allocated)
  expect(downloads).toBe(4)
  expect(errors).toEqual([])
})
