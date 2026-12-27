import { test, expect } from '@playwright/test'

test.use({ hasTouch: true })
for (const [width, height] of [
  [640, 360],
  [844, 390],
  [360, 640],
]) {
  test(
    'running, switching target and shooting with two touches at ' + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await page.locator('#play').tap()
      await expect(page.locator('body')).toHaveAttribute('data-phase', 'countdown', {
        timeout: 16000,
      })
      const session = await page.context().newCDPSession(page)
      const box = await page.locator('#stick').boundingBox()
      if (!box) throw Error('Missing joystick')
      const stick = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.12, id: 1 }
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: (typeof stick)[]) =>
        session.send('Input.dispatchTouchEvent', { type, touchPoints })
      const tap = async (key: string) => {
        const r = await page.locator('[data-key=' + key + ']').boundingBox()
        if (!r) throw Error('Missing control ' + key)
        expect(r.width).toBeGreaterThanOrEqual(44)
        expect(r.height).toBeGreaterThanOrEqual(44)
        const button = { x: r.x + r.width / 2, y: r.y + r.height / 2, id: 2 }
        await send('touchStart', [stick, button])
        await send('touchEnd', [button])
        expect(
          await page
            .locator('#stick')
            .evaluate((el) => parseFloat((el as HTMLElement).style.getPropertyValue('--dx'))),
        ).toBeGreaterThan(25)
      }
      await send('touchStart', [stick])
      await expect(page.locator('#attack')).toBeVisible({ timeout: 12000 })
      stick.x = box.x + box.width * 0.88
      stick.y = box.y + box.height * 0.5
      await send('touchMove', [stick])
      const target = page.locator('.marker.targeted')
      const initial = await target.getAttribute('data-target')
      await tap('KeyQ')
      await expect(target).not.toHaveAttribute('data-target', initial!)
      await tap('KeyK')
      await expect(page.locator('#defend')).toBeVisible({ timeout: 2200 })
      const player = page.locator('.marker').first()
      const x = async () => Number(await player.getAttribute('data-x'))
      const after = await x()
      await tap('KeyC')
      await expect.poll(x, { timeout: 3500 }).toBeGreaterThan(after + 0.75)
      await send('touchEnd', [])
      await page.screenshot({ path: info.outputPath('after-throw-' + width + '.png') })
      await expect(page.locator('body')).toHaveAttribute('data-quality', 'low')
    },
  )
}
