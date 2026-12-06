import { expect, test } from "@playwright/test";

test.describe("Room lights", () => {
  test("a room far below waits dark, lights once on entry, and stays lit", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("/");
    await page.locator("#lobby").getByRole("button", { name: "Lights off" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-lights", "on");
    await expect(page.locator("html")).toHaveClass(/\brooms-armed\b/);

    const room = page.locator("#education");
    await expect(room).not.toHaveAttribute("data-room-lit", /.*/);
    // The text is in the DOM and visible to tests and assistive tech even while the room is dark.
    await expect(page.locator("#education-title")).toBeAttached();

    await page.evaluate(() => document.getElementById("education")!.scrollIntoView({ block: "start" }));
    await expect(room).toHaveAttribute("data-room-lit", /flicker|on/);
    await expect(room).toHaveAttribute("data-room-lit", "on", { timeout: 3000 });

    // Lights off and on again: a room already lit never goes dark again.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator("#lobby").getByRole("button", { name: /Lights/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-lights", "off");
    await page.locator("#lobby").getByRole("button", { name: /Lights/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-lights", "on");
    await expect(room).toHaveAttribute("data-room-lit", "on");

    // Contact is always night and is never dimmed or lit by this.
    await expect(page.locator("#contact")).not.toHaveAttribute("data-room-lit", /.*/);
    expect(errors).toEqual([]);
  });

  test("reduced motion never dims a room", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-lights", "on");
    await page.evaluate(() => document.getElementById("education")!.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(600);
    await expect(page.locator("html")).not.toHaveClass(/\brooms-armed\b/);
    await expect(page.locator("[data-room-lit]")).toHaveCount(0);
    await ctx.close();
  });
});
