import { defineConfig, devices } from '@playwright/test'

// `docker compose run --rm e2e` (see docker-compose.yml) sets BASE_URL to its own Laravel instance.
const baseURL = process.env.BASE_URL ?? 'http://127.0.0.1:8000'

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1, // one server and one database: tests take turns, each starting from a reset of the demo data
  timeout: 60_000, // several steps wait for the open tab's next 5-s refresh
  expect: { timeout: 10_000 }, // an open tab sees another tab's change at its next 5-s refresh
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: {
    ...devices['Desktop Chrome'],
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined },
  } }],
})
