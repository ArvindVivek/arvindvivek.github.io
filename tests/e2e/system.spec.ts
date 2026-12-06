import { test, expect, type Page } from "@playwright/test";
import { ROOMS } from "../../lib/contracts";

// /kit/ carries one section per room id, so it exercises the whole system kit outside the Lobby.
const KIT = "/kit/";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test("the light switch flips html[data-lights]", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(KIT);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-lights", "on");
  const sw = page.getByRole("banner").getByRole("button", { name: /^Lights (on|off)$/ });
  await expect(sw).toHaveAttribute("aria-pressed", "true");
  await sw.click();
  await expect(html).toHaveAttribute("data-lights", "off");
  await expect(sw).toHaveAttribute("aria-pressed", "false");
  await expect(sw).toHaveAccessibleName("Lights off");
  await sw.click();
  await expect(html).toHaveAttribute("data-lights", "on");
  expect(errors).toEqual([]);
});

test("Tab reaches the skip link, the nav and every room link", async ({ page, isMobile }) => {
  await page.goto(KIT);
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toHaveText(/Skip to content/);

  const seen = new Set<string>();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    const name = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el?.getAttribute("aria-label") ?? el?.textContent?.trim() ?? "";
    });
    seen.add(name);
  }
  expect(seen).toContain("Arvind Vivekanandan, home");
  expect([...seen].some((s) => s.includes("Resume"))).toBe(true);
  expect([...seen].some((s) => /^Lights (on|off)$/.test(s))).toBe(true);
  expect(seen).toContain("Sound");
  if (isMobile) {
    expect(seen).toContain("Menu");
  } else {
    for (const r of ROOMS) expect(seen, r.label).toContain(`${r.no} ${r.label}`);
  }
});

test("the mobile sheet opens and closes (button and Esc)", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the Menu pill is the mobile navigation");
  const errors = trackErrors(page);
  await page.goto(KIT);
  const menu = page.getByRole("button", { name: "Menu" });
  const sheet = page.getByRole("dialog", { name: "Menu" });

  await menu.click();
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("link", { name: /Contact/ })).toBeVisible();
  await expect(sheet.getByRole("link", { name: "GitHub" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: /^Lights (on|off)$/ })).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();
  await expect(menu).toBeFocused();

  await menu.click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  expect(errors).toEqual([]);
});

test("the room rail is hidden on mobile and shown on desktop", async ({ page, isMobile }) => {
  await page.goto(KIT);
  const rail = page.getByRole("navigation", { name: "Rooms" });
  if (isMobile) await expect(rail).toBeHidden();
  else await expect(rail).toBeVisible();
});

test("a fine pointer gets the custom cursor", async ({ page, isMobile }) => {
  test.skip(isMobile, "touch devices never get a cursor");
  await page.goto(KIT);
  await expect(page.locator("[data-cursor-root]")).toHaveCount(1);
});

test("reduced motion renders no cursor element", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(KIT);
  await page.mouse.move(400, 400);
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.locator("[data-cursor-root]")).toHaveCount(0);
  await ctx.close();
});
