import { expect, test } from "@playwright/test";

test.describe("Lobby", () => {
  test("name, headline and links are in the server HTML (no JS needed)", async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("#lobby-title")).toContainText(/Arvind/i);
    await expect(page.locator("#lobby p", { hasText: "Software engineer" })).toBeVisible();
    await expect(page.getByTestId("lobby-children")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await ctx.close();
  });

  test("scrolling turns the lights on exactly once, and they stay on", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-lights", "off");
    await page.evaluate(() => {
      const w = window as unknown as { __flips: string[] };
      w.__flips = [];
      new MutationObserver(() => w.__flips.push(document.documentElement.dataset.lights ?? "")).observe(
        document.documentElement,
        { attributes: true, attributeFilter: ["data-lights"] },
      );
    });
    // Scroll in steps past the threshold, then back to the top.
    for (const f of [0.1, 0.2, 0.3, 0.45, 0.6]) {
      await page.evaluate((k) => window.scrollTo(0, Math.round(window.innerHeight * k)), f);
      await page.waitForTimeout(120);
    }
    await expect(page.locator("html")).toHaveAttribute("data-lights", "on");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    await expect(page.locator("html")).toHaveAttribute("data-lights", "on");
    const flips = await page.evaluate(() => (window as unknown as { __flips: string[] }).__flips);
    expect(flips).toEqual(["on"]);
    await expect(page.locator("[data-lobby-stage]")).toHaveAttribute("data-phase", /sequence|lit/);
    expect(errors).toEqual([]);
  });

  test("the lobby light switch fires the same sequence", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-lights", "off");
    await page.locator("#lobby").getByRole("button", { name: "Lights off" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-lights", "on");
    await expect(page.locator("[data-lobby-stage]")).toHaveAttribute("data-phase", "lit", { timeout: 5000 });
  });

  test("reduced motion shows the lit static wall and no canvas", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-lights", "on");
    // Scoped to the lobby: the Contact room reuses the static wall too.
    await expect(page.locator("#lobby [data-wall-static]")).toHaveCount(1);
    await expect(page.locator("[data-lobby-stage]")).toHaveAttribute("data-phase", "lit");
    await page.waitForTimeout(800);
    await expect(page.locator("canvas")).toHaveCount(0);
    await ctx.close();
  });

  test("no horizontal overflow and the wall stops drawing when hidden", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const loop = page.locator("[data-loop]");
    await expect(loop).toHaveAttribute("data-loop", "always", { timeout: 15000 });
    // Scroll the Lobby fully out of view: the render loop must stop.
    await page.evaluate(() => window.scrollTo(0, document.getElementById("lobby")!.offsetHeight + window.innerHeight));
    await expect(loop).toHaveAttribute("data-loop", "never");
  });
});
