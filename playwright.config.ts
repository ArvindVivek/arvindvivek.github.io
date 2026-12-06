import { defineConfig, devices } from "@playwright/test";

// E2E runs against the real static export (what GitHub Pages serves), not the dev server.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  use: { baseURL: "http://localhost:3778" },
  webServer: {
    command: "npx serve out -l 3778",
    url: "http://localhost:3778",
    reuseExistingServer: true,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["iPhone 15"], browserName: "chromium" } },
  ],
});
