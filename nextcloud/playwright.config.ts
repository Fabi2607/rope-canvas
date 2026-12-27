import { defineConfig } from '@playwright/test'

// Runs against the Nextcloud that start.sh starts. The tests share its files, so they run one after the other.
export default defineConfig({
  testDir: 'e2e', workers: 1, timeout: 45_000, expect: { timeout: 15_000 },
  use: { baseURL: 'http://localhost:8088', viewport: { width: 1440, height: 900 }, trace: 'retain-on-failure' },
})
