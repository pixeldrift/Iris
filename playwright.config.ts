import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests: the app as a person uses it (drag and drop, pickers, settings, accounts).
 *
 *   npm run test:e2e
 *
 * `app` tests run against the production build served by `vite preview`. `accounts` tests also start the local
 * backend (`npm run dev:api`: the real API on an in-memory Postgres with a mock of Neon Auth) and the dev server
 * pointed at it. Set PW_CHROMIUM to use an existing Chromium binary instead of Playwright's own download.
 */
const executablePath = process.env.PW_CHROMIUM || undefined
// (the tour and the tips are off for every test unless a test is about them: they would otherwise pop up over whatever it is clicking)
const guide = JSON.stringify({ state: { tourDone: true, tipsOn: false, seen: [], lastTip: '' }, version: 1 })
const storageState = (origin: string) => ({ cookies: [], origins: [{ origin, localStorage: [{ name: 'lilac-guide', value: guide }] }] })
const use = { launchOptions: { executablePath }, trace: 'retain-on-failure' as const }

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // (on a developer's machine a failure is reported at once; only CI re-tries, to ride out a slow runner)
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  projects: [
    { name: 'app', testIgnore: /(accounts|connections|sharing|backdropsync)\.spec\.ts/, use: { ...devices['Desktop Chrome'], ...use, baseURL: 'http://localhost:4173', storageState: storageState('http://localhost:4173'), viewport: { width: 1200, height: 900 } } },
    { name: 'accounts', testMatch: /(accounts|connections|sharing|backdropsync)\.spec\.ts/, fullyParallel: false, use: { ...devices['Desktop Chrome'], ...use, baseURL: 'http://localhost:5173', storageState: storageState('http://localhost:5173'), viewport: { width: 1200, height: 900 } } },
  ],
  webServer: [
    { command: 'npm run build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 180_000 },
    { command: 'npm run dev:api', url: 'http://localhost:3000/api/auth/get-session', reuseExistingServer: true, timeout: 60_000 },
    { command: 'npx vite --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 60_000, env: { VITE_NEON_AUTH_URL: 'http://localhost:5173/api/auth' } },
  ],
})
