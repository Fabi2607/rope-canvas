import { defineConfig } from '@playwright/test'

// Runs against the production build: that is the version with the service worker.
// It has its own port, so it may run next to a preview you have open (--bypass-lock).
export default defineConfig({
  testDir: 'e2e',
  // The CI worker may have few processors but count those of its host: fewer tests at once there, and more time for each.
  ...(process.env.CI && { workers: 2, timeout: 120_000, expect: { timeout: 20_000 } }),
  use: { baseURL: 'http://localhost:4317', viewport: { width: 1440, height: 900 } },
  // The build for publishing (npm run build:public). It has no packs/local, which tests never depend on.
  webServer: { command: 'npx vite preview --outDir dist-public --port 4317 --strictPort --bypass-lock', url: 'http://localhost:4317', reuseExistingServer: false },
})
