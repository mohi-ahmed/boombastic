import { expect, test } from '@playwright/test'

test('choose the player and bot difficulty, inspect a local report, then change both from home', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const radio = (name: string) => page.getByRole('radio', { name, exact: true })
  await expect(radio('Medium')).toBeChecked()
  await expect(radio('Rafi')).toBeChecked()
  await radio('Hard').check()
  await radio('Maya').check()
  await page.reload()
  await expect(radio('Hard')).toBeChecked()
  await expect(radio('Maya')).toBeChecked()
  for (const [level, hero] of [
    ['hard', 'Maya'],
    ['easy', 'Zara'],
  ]) {
    await page.locator('#play').click()
    await expect(page.locator('body')).toHaveAttribute('data-phase', 'playing', { timeout: 16000 })
    await expect(page.locator('.marker').first()).toHaveAttribute('aria-label', hero)
    await expect(page.locator('#scores')).toContainText('Rafi')
    await expect(page.locator('#scores')).not.toContainText(hero)
    await page.keyboard.down('KeyD')
    await expect
      .poll(async () => Number(await page.locator('.marker').first().getAttribute('data-x')))
      .toBeGreaterThan(2)
    await page.keyboard.up('KeyD')
    await page.locator('#pause').click()
    await page.locator('#report summary').click()
    const data = await page.locator('#saveReport').getAttribute('href')
    const stats = JSON.parse(decodeURIComponent(data!.split(',')[1]))
    expect(stats.character).toBe(hero)
    expect(stats.scores[0].name).toBe(hero)
    expect(stats.level).toBe(level)
    expect(stats.frames).toBeGreaterThan(0)
    expect(stats.firstSeconds.run).toBeLessThan(10)
    await page.locator('#homeButton').click()
    await radio('Easy').check()
    await radio('Zara').check()
  }
})
test('touch menu fits all target layouts and selects the correct radios', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true })
  try {
    const page = await context.newPage()
    await page.goto('/')
    for (const [width, height] of [
      [360, 640],
      [640, 360],
      [844, 390],
      [1366, 768],
    ]) {
      await page.setViewportSize({ width, height })
      const outside = await page.locator('#setup input,#brand button').evaluateAll((controls) =>
        controls
          .filter((el) => {
            const b = el.getBoundingClientRect()
            return (
              b.x < 0 ||
              b.y < 0 ||
              b.bottom > innerHeight ||
              b.right > innerWidth ||
              b.width < 44 ||
              b.height < 44
            )
          })
          .map((el) => el.outerHTML),
      )
      expect(outside).toEqual([])
      for (const name of ['Bruno', 'Easy', 'Medium', 'Hard']) {
        const radio = page.getByRole('radio', { name, exact: true })
        await radio.tap()
        await expect(radio).toBeChecked()
      }
    }
  } finally {
    await context.close()
  }
})
