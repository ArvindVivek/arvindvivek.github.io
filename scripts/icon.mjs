// Draws the AV mark from the menu as the site icon: app/icon.png and app/apple-icon.png.
// Needs a running server: node scripts/icon.mjs [baseUrl]
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const base = (process.argv[2] ?? "http://localhost:3778").replace(/\/$/, "");
const browser = await chromium.launch();
try {
  for (const [file, px, radius] of [["icon.png", 192, 42], ["apple-icon.png", 180, 0]]) {
    const page = await browser.newPage({ viewport: { width: px, height: px } });
    await page.goto(base);
    await page.evaluate(async ({ px, radius }) => {
      // Same letters and font as the menu; sized so the pair fills the square and stays readable at 16px.
      document.body.innerHTML = `<div id="i" style="position:fixed;inset:0;border-radius:${radius}px;background:#1B2CC1;color:#fff;display:flex;align-items:center;justify-content:center"><span class="display" style="font-size:${px * 0.86}px;line-height:1">AV</span></div>`;
      document.documentElement.style.background = "transparent";
      await document.fonts.ready;
    }, { px, radius });
    await page.screenshot({ path: fileURLToPath(new URL(`../app/${file}`, import.meta.url)), omitBackground: true });
  }
} finally {
  await browser.close();
}
