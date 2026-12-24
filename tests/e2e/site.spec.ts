import { test, expect, type Page } from "@playwright/test";
import { SECTIONS } from "../../lib/sections";

const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on("console", (m) => m.type() === "error" && list.push(m.text()));
  page.on("pageerror", (e) => list.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" }); // menu jumps land at once
  await page.goto("/");
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

const menu = (page: Page) => page.getByRole("navigation", { name: "Sections" });
/** Clicks every tab and row of a section and calls `check` after each. */
async function clickThrough(page: Page, id: string, check: () => Promise<void>) {
  const s = page.locator(`#${id}`);
  await check();
  const tabs = s.getByRole("group").first().getByRole("button");
  const n = id === "projects" || id === "community" ? 1 : await tabs.count();
  for (let t = 0; t < n; t++) {
    if (n > 1) await tabs.nth(t).click();
    await check();
    const rows = s.locator("li > button[aria-pressed], li > div > button[aria-pressed]");
    for (let r = 0; r < (await rows.count()); r++) {
      await rows.nth(r).click();
      await check();
    }
  }
}

test("the menu jumps to every section and marks it", async ({ page }) => {
  for (const s of [...SECTIONS].reverse()) {
    await menu(page).getByRole("link", { name: s.label }).click();
    // Its top lands right under the menu (a phone section can be taller than the screen).
    await expect.poll(() => page.locator(`#${s.id}`).evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBeLessThanOrEqual(105);
    await expect(menu(page).getByRole("link", { name: s.label })).toHaveAttribute("aria-current", "true");
  }
});

for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080]]) {
  test(`every section stays one screen at ${w}x${h}, whatever is clicked`, async ({ page, isMobile }) => {
    test.skip(isMobile, "wide screens only");
    await page.setViewportSize({ width: w, height: h });
    for (const s of SECTIONS) {
      const check = async () => expect(await page.locator(`#${s.id}`).evaluate((e) => e.getBoundingClientRect().height), s.id).toBeLessThanOrEqual(h);
      if (s.id === "home") await check();
      else await clickThrough(page, s.id, check);
    }
  });
}

test("a mouse wheel moves on and settles on a whole section", async ({ page, isMobile }) => {
  test.skip(isMobile, "wide screens only");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await page.mouse.move(700, 450);
  const y = () => page.evaluate(() => Math.round(scrollY));
  await page.mouse.wheel(0, 120); // one step
  await expect.poll(y).toBe(900);
  await page.waitForTimeout(300);
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 120); // a long spin passes sections freely
  await expect.poll(y).toBe(2700);
  await page.waitForTimeout(300);
  await page.mouse.wheel(0, -120);
  await expect.poll(y).toBe(1800);
});

test("the page stays short and never scrolls sideways", async ({ page, isMobile }) => {
  const d = await page.evaluate(() => ({ h: document.documentElement.scrollHeight / innerHeight, w: document.documentElement.scrollWidth - innerWidth }));
  expect(d.w).toBeLessThanOrEqual(0);
  expect(d.h).toBeLessThanOrEqual(isMobile ? 15 : 8.01); // was 29 screens on a laptop, 43 on a phone
});

test("clicking a role shows its details", async ({ page }) => {
  const s = page.locator("#experience");
  await s.getByRole("button", { name: /Amazon/ }).click();
  await expect(s.getByRole("heading", { name: "Software Development Engineer" }).filter({ visible: true })).toHaveCount(1);
  await expect(s.getByText(/408 tickets/).filter({ visible: true })).toHaveCount(1);
  await s.getByRole("button", { name: "Berkeley", exact: true }).click();
  await expect(s.getByRole("button", { name: /Stoke Space/ })).toBeVisible();
});

test("picking an app and a hackathon project swaps the preview", async ({ page }) => {
  const kl = page.locator("#projects");
  await kl.getByRole("button", { name: "Spark" }).click();
  await expect(kl.getByRole("heading", { name: "Spark" })).toBeVisible();
  await expect(kl.getByRole("link", { name: /Live app/ })).toHaveAttribute("href", "https://sparkflight.vercel.app");
  const hk = page.locator("#hackathons");
  await hk.getByRole("button", { name: "2026", exact: true }).click();
  await hk.getByRole("button", { name: /Lumina/ }).click();
  await expect(hk.getByRole("heading", { name: "Lumina" }).filter({ visible: true })).toHaveCount(1);
});

test("a project's pictures have arrows and move on by themselves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  const s = page.locator("#projects");
  await s.scrollIntoViewIfNeeded();
  const dot = (n: number) => s.getByRole("button", { name: `Picture ${n}` });
  await s.getByRole("button", { name: "Next picture of ValVision" }).click();
  await expect(dot(2)).toHaveAttribute("aria-pressed", "true");
  await s.getByRole("button", { name: "Previous picture of ValVision" }).click();
  await s.getByRole("button", { name: "Previous picture of ValVision" }).click(); // wraps round to the last
  await expect(dot(5)).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(5, 5); // off the pictures, so they play again
  await expect(dot(1)).toHaveAttribute("aria-pressed", "true", { timeout: 7000 });
  await s.getByRole("button", { name: "Pause the pictures" }).click();
  await page.mouse.move(5, 5);
  await page.waitForTimeout(4500);
  await expect(dot(1)).toHaveAttribute("aria-pressed", "true");
});

test("More leads to Kitchen Labs", async ({ page }) => {
  const s = page.locator("#projects");
  await s.getByRole("button", { name: "More" }).click();
  await expect(s.getByRole("link", { name: /Glint/ })).toHaveAttribute("href", "https://kitchenlabs-one.vercel.app/apps/glint");
  await expect(s.getByRole("link", { name: /All apps and games/ })).toHaveAttribute("href", "https://kitchenlabs-one.vercel.app");
});

test("an award card turns over to say what it was for", async ({ page }) => {
  const card = page.locator("#awards").getByRole("button", { name: /Amazon Q/ });
  await expect(card).toHaveAttribute("aria-pressed", "false");
  await card.click();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByText(/learn any codebase/)).toBeVisible();
});

test("follows the system's light or dark until someone picks, and stays readable", async ({ page }) => {
  const dark = () => page.evaluate(() => document.documentElement.classList.contains("dark"));
  expect(await dark()).toBe(false);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(dark).toBe(true);
  // Section titles and gray text against the page: 4.5:1, painted and read back as real pixels.
  const worst = await page.evaluate(() => {
    const cx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const lum = (color: string) => {
      cx.fillStyle = color;
      cx.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...cx.getImageData(0, 0, 1, 1).data].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const back = lum(getComputedStyle(document.documentElement).backgroundColor);
    return Math.min(...[...document.querySelectorAll("h1, h2, .panel p")].map((e) => (lum(getComputedStyle(e).color) + 0.05) / (back + 0.05)));
  });
  expect(worst).toBeGreaterThanOrEqual(4.5);
  await page.getByRole("button", { name: "Switch between light and dark" }).click();
  expect(await dark()).toBe(false);
  await page.reload();
  expect(await dark()).toBe(false); // the choice is kept
  await page.getByRole("button", { name: "Switch between light and dark" }).click();
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(dark).toBe(false); // back to following the system
});

test("the menu links to every profile", async ({ page }) => {
  const to = { GitHub: "https://github.com/ArvindVivek", LinkedIn: "https://www.linkedin.com/in/arvind-vivekanandan", X: "https://x.com/arvindvivek03" };
  for (const [name, href] of Object.entries(to)) await expect(page.getByRole("link", { name, exact: true }).filter({ visible: true })).toHaveAttribute("href", href);
});

test("resume, icon and unknown pages", async ({ page, request }) => {
  expect((await request.get("/resume.pdf")).status()).toBe(200);
  const icon = await page.locator('link[rel="icon"]').first().getAttribute("href");
  expect((await request.get(icon!)).status()).toBe(200);
  expect((await request.get("/nope/")).status()).toBe(404);
});
