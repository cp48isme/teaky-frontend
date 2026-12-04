import { defineConfig, devices } from '@playwright/test';

/**
 * Browser-level tests of the critical clicks (rev 48 walk addendum, 30 Nov
 * 2026, item 0). They run against a real backend seeded with the screenshot
 * shop (`scripts/seed_screenshot_shop.py` in printer-agent2); the seed's
 * credentials JSON is named by E2E_CREDS. Each test clicks one control and
 * asserts what happened — a result, a refusal, a form, a landing — never
 * what merely rendered.
 *
 *   E2E_CREDS=/path/creds.json npx playwright test --project=chromium
 *   E2E_CREDS=/path/creds.json npx playwright test --project=webkit-iphone
 *
 * The vite dev server proxies /api to the backend on :8000; locally a running
 * one is reused, in CI this config starts it.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
  },
  projects: [
    { name: 'chromium', testIgnore: /(floor|batch-phone)-webkit\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    // The floor on a phone (4 Dec 2026): Safari's engine at an iPhone's size.
    // Needs the seeded batches routed (backfill_lane_routes.py --apply).
    // The batch page at 390 px (floor walk 4 Dec 2026, F1): no sideways scroll.
    { name: 'webkit-iphone', testMatch: /(floor|batch-phone)-webkit\.spec\.ts/, use: { ...devices['iPhone 13'] } },
  ],
  webServer: {
    command: 'npx vite --port 5173 --strictPort',
    url: 'http://localhost:5173/',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
