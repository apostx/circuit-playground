import { defineConfig, devices } from '@playwright/test'

const PORT = 4173

/**
 * Tries the built page in the engines of Chrome, Firefox and Safari. `npm run build` comes first.
 * An iPhone has the engine of Safari and a touch screen.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Most of the time goes by with watching lamps blink, so the tests hardly get in each other's way.
  workers: '100%',
  timeout: 90_000,
  // Machines on GitHub are sometimes several times slower than usual. Waiting costs nothing when a page is quick.
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${PORT}/`, locale: 'en-US', screenshot: 'only-on-failure' },
  webServer: { command: `npm run preview -- --port ${PORT} --strictPort`, port: PORT, reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } } },
    // The engine is the same, so solving every level once more would show nothing new.
    { name: 'iphone', use: devices['iPhone 14'], grepInvert: /every solution/ },
  ],
})
