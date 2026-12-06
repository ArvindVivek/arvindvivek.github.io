// Renders /og/ at 1200x630 (DPR 1) to public/og.png. Needs a running server: node scripts/og.mjs [baseUrl]
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const base = (process.argv[2] ?? "http://localhost:3778").replace(/\/$/, "");
const out = fileURLToPath(new URL("../public/og.png", import.meta.url));

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(`${base}/og/`, { waitUntil: "networkidle" });
  // Hide the Next dev overlay if this runs against a dev server.
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  console.log(`wrote ${out}`);
} finally {
  await browser.close();
}
