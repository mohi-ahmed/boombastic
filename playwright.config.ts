import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

const baseURL = 'http://127.0.0.1:4173'
const hasChrome = existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')

export default defineConfig({
  testDir: 'tests/browser',
  timeout: 45000,
  workers: 1,
  use: {
    baseURL,
    channel: process.env.PW_CHANNEL ?? (hasChrome ? 'chrome' : undefined),
    launchOptions: {
      args:
        process.env.PW_SOFTWARE === '1'
          ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
          : ['--enable-unsafe-swiftshader'],
    },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
})
