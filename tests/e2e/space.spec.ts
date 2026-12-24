import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

const errors: string[] = [];
const open = async (page: Page) => {
  errors.length = 0;
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/"); await expect(page.locator("canvas")).toHaveClass(/opacity-100/, { timeout: 40_000 });
};
/** How much there is to see in the middle of the screen: 0 for a flat color. One bad number in a shader turns it all black. */
const picture = async (page: Page) => {
  const v = page.viewportSize()!, shot = await page.screenshot({ clip: { x: v.width * 0.1, y: v.height * 0.2, width: v.width * 0.8, height: v.height * 0.55 } });
  return (await sharp(shot).greyscale().stats()).channels[0].stdev;
};
const place = (page: Page, name: string) => page.getByRole("group", { name: "Places" }).getByRole("button", { name });

test("opens on the astronaut, with the logo, links and name, and nothing scrolls", async ({ page }) => {
  await open(page); await page.waitForTimeout(6500);
  expect(await picture(page)).toBeGreaterThan(12);
  const to = { GitHub: "https://github.com/ArvindVivek", LinkedIn: "https://www.linkedin.com/in/arvind-vivekanandan", X: "https://x.com/arvindvivek03" };
  for (const [name, href] of Object.entries(to)) await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  await expect(page.getByRole("link", { name: "Email" })).toHaveAttribute("href", /^mailto:.+@/);
  expect((await page.getByRole("button", { name: "Back to the astronaut" }).boundingBox())!.width).toBeGreaterThanOrEqual(72);
  expect(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0]);
  expect(errors).toEqual([]);
});

test("every place can be visited and does its one thing", async ({ page }) => {
  await open(page);
  const act = page.locator("button.touch-none"), hold = async (ms: number) => { const b = (await act.boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(ms); };
  await page.waitForTimeout(5200);
  await place(page, "Lost ship").click(); await expect(place(page, "Lost ship")).toHaveAttribute("aria-pressed", "true"); await page.waitForTimeout(3600); expect(await picture(page)).toBeGreaterThan(12);
  await act.click(); await expect(act).toHaveText("Let it sleep");
  await place(page, "Rocket").click(); await page.waitForTimeout(3600); await hold(1500); expect(await picture(page)).toBeGreaterThan(12); await page.mouse.up(); await page.waitForTimeout(900); expect(await picture(page)).toBeGreaterThan(8);
  // Holding on at the black hole pulls you through, back to the astronaut under another sky.
  await place(page, "Black hole").click(); await page.waitForTimeout(3800); expect(await picture(page)).toBeGreaterThan(12); await hold(3600); await expect(place(page, "Astronaut")).toHaveAttribute("aria-pressed", "true"); await page.mouse.up();
  await page.waitForTimeout(3800); expect(await picture(page)).toBeGreaterThan(12); expect(errors).toEqual([]);
});

test("objects are reached by clicking them, and Escape or the logo leads back", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "positions differ on a phone; the dots are tested there");
  await open(page); await page.waitForTimeout(6000);
  await page.mouse.click(1240, 660); await expect(place(page, "Rocket")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape"); await expect(place(page, "Astronaut")).toHaveAttribute("aria-pressed", "true");
  await place(page, "Black hole").focus(); await page.keyboard.press("Enter"); await expect(place(page, "Black hole")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Back to the astronaut" }).click(); await expect(place(page, "Astronaut")).toHaveAttribute("aria-pressed", "true");
});

test("without 3D there is still a picture and every link", async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto("/"); await expect(page.getByAltText("An astronaut drifting in space")).toBeVisible(); await expect(page.getByRole("link")).toHaveCount(4);
});

test("an unknown page leads home", async ({ page }) => { await page.goto("/404.html"); await expect(page.getByRole("link", { name: "Drift back" })).toHaveAttribute("href", "/"); });
