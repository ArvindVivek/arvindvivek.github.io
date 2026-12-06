import { expect, test, type Page } from "@playwright/test";

// Orchestrator: re-point to "/" at integration.
const PAGE = "/preview-d/";

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

test.describe("Record wing", () => {
  test("every experience entry is reachable and expandable by keyboard", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(PAGE);

    // Featured panels: any entry with hidden highlights has a "Show N more" button.
    const panels = page.locator("[data-exp-panel]");
    const nPanels = await panels.count();
    expect(nPanels).toBeGreaterThanOrEqual(5);
    expect(await panels.first().getAttribute("id")).toBe("exp-amazon"); // Amazon leads the stack
    let expandable = 0;
    for (let i = 0; i < nPanels; i++) {
      const btn = panels.nth(i).locator("button[aria-expanded]");
      if (!(await btn.count())) continue;
      expandable++;
      await btn.focus();
      await expect(btn).toBeFocused();
      await expect(btn).toHaveAttribute("aria-expanded", "false");
      await page.keyboard.press("Enter");
      await expect(btn).toHaveAttribute("aria-expanded", "true");
      const region = page.locator(`#${await btn.getAttribute("aria-controls")}`.replace(/:/g, "\\:"));
      await expect(region).toBeVisible();
    }
    expect(expandable).toBeGreaterThanOrEqual(1);

    // Ledger: every row is a real button; Space opens it, the region becomes visible.
    const rows = page.locator("[data-ledger-row] > button");
    const nRows = await rows.count();
    expect(nRows).toBeGreaterThanOrEqual(20);
    for (let i = 0; i < nRows; i++) {
      const row = rows.nth(i);
      expect(await row.evaluate((el) => el.tagName)).toBe("BUTTON");
      await row.focus();
      await expect(row).toBeFocused();
      await expect(row).toHaveAttribute("aria-expanded", "false");
      await page.keyboard.press("Space");
      await expect(row).toHaveAttribute("aria-expanded", "true");
      const region = page.locator(`#${await row.getAttribute("aria-controls")}`.replace(/:/g, "\\:"));
      await expect(region).toBeVisible();
      await page.keyboard.press("Space");
      await expect(row).toHaveAttribute("aria-expanded", "false");
    }
    expect(errors).toEqual([]);
  });

  test("email click copies and shows the toast; mailto fallback is in the markup", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
    const errors = collectErrors(page);
    await page.goto(PAGE);
    const link = page.locator("#contact a[href^='mailto:']");
    await expect(link).toHaveCount(1);
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await expect(page.getByText("Email copied")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("resume link points at /resume.pdf and it serves a PDF", async ({ page, request }) => {
    await page.goto(PAGE);
    const href = await page.locator("#contact a", { hasText: "Resume" }).getAttribute("href");
    expect(href).toBe("/resume.pdf");
    const res = await request.get("/resume.pdf");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/pdf");
  });

  test("Contact stays night-styled and readable with the lights on", async ({ page }) => {
    await page.goto(PAGE);
    await page.evaluate(() => (document.documentElement.dataset.lights = "on"));
    const section = page.locator("#contact");
    await expect(section).toHaveClass(/night/);
    const px = await page.evaluate(() => {
      const s = document.querySelector("#contact") as HTMLElement;
      const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const lum = ([r, g, b]: number[]) => {
        const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const ratio = (a: number[], b: number[]) => {
        const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
        return (hi + 0.05) / (lo + 0.05);
      };
      const wall = rgb(getComputedStyle(s).backgroundColor);
      const pick = (sel: string, from = s) => rgb(getComputedStyle(from.querySelector(sel) as HTMLElement).color);
      return {
        title: ratio(pick("#contact-title"), wall),
        line: ratio(pick("p.font-serif"), wall),
        email: ratio(pick("a[href^='mailto:']"), wall),
        wall,
      };
    });
    expect(px.wall.reduce((a, b) => a + b, 0)).toBeLessThan(60); // a dark wall, not the lit plaster
    expect(px.title).toBeGreaterThanOrEqual(4.5);
    expect(px.line).toBeGreaterThanOrEqual(4.5);
    expect(px.email).toBeGreaterThanOrEqual(4.5);
  });

  test("no horizontal overflow, zero console errors, footer back-to-top works", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(PAGE);
    for (const id of ["hello", "experience", "education", "beyond", "contact"]) {
      await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Back to top" }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 8000 }).toBeLessThan(50);
    expect(errors).toEqual([]);
  });
});
