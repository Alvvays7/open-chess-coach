// Browser tests of the main journeys, run against the built site.
// Locally: npm run build && npm run test:e2e
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 30_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:4173",
    // Your installed Chrome here; Playwright's own Chromium on GitHub.
    channel: process.env.CI ? undefined : "chrome",
    viewport: { width: 1280, height: 900 },
  },
  webServer: {
    command: "node tests/serve-static.mjs",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
  },
});
