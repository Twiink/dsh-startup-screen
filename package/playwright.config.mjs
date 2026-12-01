import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './test/browser',
  workers: 1,
  timeout: 30_000,
  outputDir: '../work/playwright-results',
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:41237', viewport: { width: 1440, height: 1000 }, headless: true, screenshot: 'off', trace: 'off', launchOptions: { ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox'] } },
  webServer: { command: 'node test/fixture-server.mjs', url: 'http://127.0.0.1:41237/__test/now', reuseExistingServer: false, timeout: 30_000 }
})
