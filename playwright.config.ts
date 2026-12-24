import { defineConfig, devices } from "@playwright/test";

// Runs against the real static export. The new headless mode with a real graphics chip: the old one draws WebGL on the CPU, far too slowly.
const external = process.env.PW_BASE_URL;
const gpu = { channel: "chromium", launchOptions: { args: ["--enable-gpu", "--ignore-gpu-blocklist", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])] } };

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  workers: 2,
  use: { baseURL: external ?? "http://localhost:3778" },
  webServer: external ? undefined : { command: "npx serve out -l 3778", url: "http://localhost:3778", reuseExistingServer: true },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, ...gpu } },
    { name: "mobile", use: { ...devices["iPhone 15"], browserName: "chromium", ...gpu } },
  ],
});
