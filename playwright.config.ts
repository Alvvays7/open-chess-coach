// Browser tests of the main journeys, run against the built site.
// Locally: npm run build && npm run test:e2e (Chrome, then iPhone Safari)
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 30_000 },
  retries: process.env.CI ? 1 : 0,
  // Two browsers at a time locally: as fast, and more start up reliably on
  // a busy computer.
  workers: process.env.CI ? undefined : 2,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:4173",
  },
  projects: [
    {
      name: "chrome",
      use: {
        // Your installed Chrome here; Playwright's own Chromium on GitHub.
        channel: process.env.CI ? undefined : "chrome",
        viewport: { width: 1280, height: 900 },
      },
    },
    // Safari's engine on an iPhone screen. Every iPhone browser uses it.
    { name: "iphone", use: { ...devices["iPhone 15"] } },
  ],
  webServer: {
    command: "node tests/serve-static.mjs",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
  },
});
