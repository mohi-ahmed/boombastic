import { test, expect, type Page } from '@playwright/test'

async function play(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await page.goto('/')
  await page.getByRole('button', { name: /Play match/ }).click()
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing', { timeout: 17000 })
  await expect(page.locator('#markers .marker')).toHaveCount(4)
  expect(errors).toEqual([])
  return errors
}

async function x(page: Page) {
  return Number(await page.locator('.marker').first().getAttribute('data-x'))
}

test('desktop moves across the court, reverses, pauses and resumes', async ({ page }, info) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  const errors = await play(page)
  await page.screenshot({ path: info.outputPath('centre.png') })
  await page.keyboard.down('KeyD')
  await expect.poll(() => x(page), { timeout: 10000 }).toBeGreaterThan(14)
  await page.screenshot({ path: info.outputPath('edge.png') })
  await page.keyboard.up('KeyD')
  await page.keyboard.down('KeyA')
  await expect.poll(() => x(page), { timeout: 10000 }).toBeLessThan(9)
  await page.keyboard.up('KeyA')
  await page.keyboard.press('Escape')
  await expect(page.locator('#title')).toHaveText('Paused')
  const time = await page.locator('#timer').innerText()
  await page.waitForTimeout(1150)
  expect(await page.locator('#timer').innerText()).toBe(time)
  await page.getByRole('button', { name: 'Resume' }).click()
  await expect(page.locator('#timer')).not.toHaveText(time)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'paused')
  await page.locator('#homeButton').click()
  await expect(page.locator('#home')).toBeVisible()
  await page.screenshot({ path: info.outputPath('home.png') })
  expect(errors).toEqual([])
})

async function grabBall(page: Page) {
  await page.setViewportSize({ width: 1000, height: 650 })
  await page.goto('/')
  await page.locator('#play').click()
  await page.keyboard.down('KeyW')
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'countdown', { timeout: 14000 })
  await expect(page.locator('#attack')).toBeHidden()
  await expect(page.locator('#attack')).toBeVisible({ timeout: 10000 })
  await page.keyboard.up('KeyW')
}

test('starts on held movement, switches the target and throws', async ({ page }, info) => {
  await grabBall(page)
  const target = page.locator('.marker.targeted')
  const original = await target.getAttribute('data-target')
  await page.keyboard.press('KeyQ')
  await expect(target).not.toHaveAttribute('data-target', original!)
  await page.screenshot({ path: info.outputPath('target.png') })
  await page.keyboard.press('KeyJ')
  await expect(page.locator('#defend')).toBeVisible({ timeout: 2400 })
})

test('Space throws when holding the ball and jumps when defending', async ({ page }) => {
  await grabBall(page)
  await page.keyboard.press('Space')
  await expect(page.locator('#defend')).toBeVisible({ timeout: 1800 })
  await page.locator('#pause').click()
  await page.locator('#homeButton').click()
  await page.locator('#play').click()
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing', { timeout: 14000 })
  const player = page.locator('.marker').first()
  const top = () => player.evaluate((el) => parseFloat(el.style.top))
  const standing = await top()
  await page.keyboard.press('Space')
  await expect.poll(top, { timeout: 1500, intervals: [30, 60, 90] }).toBeLessThan(standing - 3)
})

test('only a left double-click on the court fires the selected shot', async ({ page }) => {
  await grabBall(page)
  await page.locator('#powers button').first().dblclick()
  await page.mouse.click(230, 320)
  await page.waitForTimeout(450)
  await expect(page.locator('#attack')).toBeVisible()
  await page.mouse.dblclick(300, 320, { button: 'left' })
  await expect(page.locator('#defend')).toBeVisible({ timeout: 1800 })
})

test('a single rival click targets and a double-click throws', async ({ page }) => {
  await grabBall(page)
  const opponent = page.locator('.marker[data-target]:not(.targeted)').last()
  const id = await opponent.getAttribute('data-target')
  const marker = page.locator(`.marker[data-target="${id}"]`)
  const clickRival = async (clickCount: number) => {
    const box = await marker.boundingBox()
    if (!box) throw Error('Rival is missing')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { clickCount })
  }
  await clickRival(1)
  await expect(marker).toHaveClass(/targeted/, { timeout: 1000 })
  await clickRival(2)
  await expect(page.locator('#defend')).toBeVisible({ timeout: 1800 })
})

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 640, height: 360 } })
  test('a second finger leaves movement active, cancellation releases it and portrait fits', async ({
    page,
  }, info) => {
    const errors = await play(page)
    const session = await page.context().newCDPSession(page)
    const pad = await page.locator('#stick').boundingBox()
    const jump = await page.locator('[data-key=Space]').boundingBox()
    if (!pad || !jump) throw Error('Touch controls not visible')
    const move = { x: pad.x + pad.width * 0.88, y: pad.y + pad.height * 0.5, id: 1 }
    const action = { x: jump.x + 20, y: jump.y + 20, id: 2 }
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [move] })
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [move, action],
    })
    await expect.poll(() => x(page)).toBeGreaterThan(1)
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await page.waitForTimeout(450)
    const after = await x(page)
    await page.waitForTimeout(300)
    expect(Math.abs((await x(page)) - after)).toBeLessThan(1)
    for (const [width, height] of [
      [640, 360],
      [844, 390],
      [360, 640],
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(320)
      await page.screenshot({ path: info.outputPath('phone-' + width + '.png') })
      const clipped = await page
        .locator('#game button:visible:not(.marker), #stick, .marker span')
        .evaluateAll((els) =>
          els
            .filter((el) => {
              const r = el.getBoundingClientRect()
              return (
                r.x < 0 ||
                r.y < 0 ||
                r.right > innerWidth ||
                r.bottom > innerHeight ||
                (el.tagName === 'BUTTON' && (r.width < 44 || r.height < 44))
              )
            })
            .map((el) => el.outerHTML),
        )
      expect(clipped).toEqual([])
    }
    expect(errors).toEqual([])
  })
})

test('reports missing WebGL 2 and keeps the menu available', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null })
  })
  await page.goto('/')
  await page.locator('#play').click()
  await expect(page.locator('#error')).toContainText('WebGL 2')
  await expect(page.locator('#help')).toBeVisible()
})
