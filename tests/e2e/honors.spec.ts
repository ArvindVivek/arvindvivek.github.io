import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

const PAGE = "/";
const R = fileURLToPath(new URL("../..", import.meta.url));
const awards = JSON.parse(readFileSync(join(R, "content/awards.json"), "utf8")) as { category: string }[];
const certs = JSON.parse(readFileSync(join(R, "content/certifications.json"), "utf8")) as {
  id: string;
  credentialUrl: string | null;
}[];

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

test.describe("Honors wing", () => {
  test("award and cert counts equal the JSON, no console errors, no overflow", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(PAGE);
    await expect(page.locator('[data-testid="award-grid"] > li')).toHaveCount(awards.length);
    await expect(page.locator('[data-testid="cert-card"]')).toHaveCount(certs.length);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test("category filter works by keyboard and an award opens a dialog", async ({ page }) => {
    await page.goto(PAGE);
    const group = page.getByRole("group", { name: "Filter awards by category" });
    const cat = awards[0].category;
    const expected = awards.filter((a) => a.category === cat).length;
    const buttons = group.getByRole("button");
    // Walk the chips with the arrow keys until one is focused whose count matches, then press Enter.
    await buttons.first().focus();
    let picked = false;
    const n = await buttons.count();
    for (let i = 1; i < n && !picked; i++) {
      await page.keyboard.press("ArrowRight");
      const text = (await buttons.nth(i).innerText()).replace(/\s+/g, " ");
      const count = Number(text.trim().split(" ").pop());
      if (count === expected) {
        await page.keyboard.press("Enter");
        picked = true;
      }
    }
    expect(picked).toBe(true);
    await expect(group.locator('button[aria-pressed="true"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="award-grid"] > li')).toHaveCount(expected);

    await page.locator('[data-testid="award-grid"] button').first().press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("cert card flips on Enter; Verify only when a credential URL exists", async ({ page }) => {
    await page.goto(PAGE);
    const withUrl = certs.filter((c) => c.credentialUrl).length;
    await expect(page.locator('[data-testid="cert-card"] a', { hasText: "Verify" })).toHaveCount(withUrl);

    const card = page.locator('[data-testid="cert-card"]').first();
    const front = card.locator("button[aria-pressed]");
    await front.scrollIntoViewIfNeeded();
    await front.focus();
    await expect(front).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Enter");
    await expect(card.getByText("Credential ID")).toBeVisible();
    await expect(card.getByRole("button", { name: "Back" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(front).toHaveAttribute("aria-pressed", "false");
  });

  test("tool tiles render and a missing page shows the 404 copy", async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator("#tools li").first()).toBeVisible();
    await page.goto("/some-missing-page/");
    await expect(page.getByRole("heading", { name: "This room is empty." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to the start" })).toBeVisible();
    await expect(page.getByRole("link", { name: "See all work" })).toHaveAttribute("href", "/work/");
  });

  test("og.png is 1200x630; robots and sitemap respond", async ({ request }) => {
    const og = await request.get("/og.png");
    expect(og.ok()).toBe(true);
    const buf = await og.body();
    expect(buf.readUInt32BE(16)).toBe(1200);
    expect(buf.readUInt32BE(20)).toBe(630);
    const robots = await request.get("/robots.txt");
    expect(robots.ok()).toBe(true);
    expect(await robots.text()).toContain("Disallow: /kit/");
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.ok()).toBe(true);
    const urls = await sitemap.text();
    expect(urls).toContain("https://arvindvivek.vercel.app/work/");
    expect(urls).not.toContain("github.io");
    expect(await robots.text()).toContain("https://arvindvivek.vercel.app/sitemap.xml");
  });
});
