import { defineConfig, devices } from "@playwright/test";

// The gate runs e2e against the real static export (what Vercel and GitHub Pages serve).
// Builder agents may point at their own dev server with PW_BASE_URL=http://localhost:<port>.
const external = process.env.PW_BASE_URL;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  use: { baseURL: external ?? "http://localhost:3778" },
  webServer: external
    ? undefined
    : { command: "npx serve out -l 3778", url: "http://localhost:3778", reuseExistingServer: true },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["iPhone 15"], browserName: "chromium" } },
  ],
});
