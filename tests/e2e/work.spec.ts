import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

const PAGE = "/";
const R = fileURLToPath(new URL("../..", import.meta.url));
const projects = JSON.parse(readFileSync(join(R, "content/projects.json"), "utf8")) as {
  slug: string;
  kind: string;
  cover: unknown;
  gallery?: unknown[];
}[];
const studioApps = projects.filter((p) => p.kind === "kitchenlabs");

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

async function overflowX(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

const noCover = projects.find((p) => !p.cover)!;
const withGallery = projects.find((p) => (p.gallery?.length ?? 0) > 1)!;

test.describe("Work wing", () => {
  test("rooms render: work rows, storage strip, studio wall of the hand-picked apps, hackathon badges", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(PAGE);
    await expect(page.locator('[data-testid="work-row"]').first()).toBeVisible();
    await expect(page.locator('[data-testid="storage-strip"]')).toBeAttached();
    await expect(page.locator('[data-testid="studio-tile"]')).toHaveCount(studioApps.length);
    await expect(page.locator('[data-testid="studio-tile"]', { hasText: "Coming soon" })).toHaveCount(1);
    await expect(page.locator('#studio a[href="https://kitchenlabs-one.vercel.app"]')).toBeAttached();
    await expect(page.locator('#hackathons a[href="https://overnight-arvind.vercel.app"]')).toBeAttached();
    await expect(page.locator('[data-testid="lanyard"]').first()).toBeAttached();
    expect(await overflowX(page)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test("every project slug exports a page", async ({ page, request }, info) => {
    test.skip(info.project.name !== "desktop", "one pass is enough");
    test.setTimeout(180_000);
    await page.goto("/work/");
    const hrefs = await page.locator('[data-testid="work-card"] a').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(new Set(hrefs).size).toBe(projects.length);
    for (const p of projects) {
      const res = await request.get(`/work/${p.slug}/`);
      expect(res.status(), p.slug).toBe(200);
    }
    expect((await request.get("/work/not-a-project/")).status()).toBe(404);
  });

  test("the studio wall has no gaps at phone, tablet and desktop widths", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "sets its own widths");
    for (const width of [390, 834, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(PAGE);
      // Each tile plus one gap on both axes must add up to the whole wall plus one gap.
      const fill = await page.locator('[data-testid="studio-wall"]').evaluate((ul: HTMLElement) => {
        const gap = parseFloat(getComputedStyle(ul).rowGap);
        const area = (e: HTMLElement) => (e.offsetWidth + gap) * (e.offsetHeight + gap);
        return [...ul.children].reduce((s, li) => s + area(li as HTMLElement), 0) / area(ul);
      });
      expect(fill, `${width}px`).toBeGreaterThan(0.98);
      expect(fill, `${width}px`).toBeLessThan(1.02);
    }
  });

  test("Hanoot says coming soon and has no link out", async ({ page }) => {
    await page.goto("/work/hanoot/");
    await expect(page.locator('[data-testid="project-facts"]')).toContainText("Coming soon");
    await expect(page.locator('article a[href^="http"]')).toHaveCount(0);
  });

  for (const slug of ["diploy", noCover.slug, withGallery.slug]) {
    test(`detail page /work/${slug}/ renders with no errors or overflow`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.goto(`/work/${slug}/`);
      await expect(page.locator("h1")).toBeVisible();
      await expect(page.locator('[data-testid="project-facts"]')).toBeVisible();
      await expect(page.getByRole("link", { name: "All work" })).toBeVisible();
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  }

  test("kind filter and sort work by keyboard and mirror the URL", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/work/");
    const kinds = page.getByRole("group", { name: "Filter projects by type" });
    await kinds.getByRole("button").first().focus();
    // Arrow to the hackathon chip, then press Enter.
    for (let i = 0; i < 8; i++) {
      const name = await page.evaluate(() => document.activeElement?.textContent ?? "");
      if (/^Hackathon builds/i.test(name)) break;
      await page.keyboard.press("ArrowRight");
    }
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/[?&]kind=hackathon/);
    const hack = projects.filter((p) => p.kind === "hackathon").length;
    await expect(page.locator('[data-testid="work-card"]')).toHaveCount(hack);
    const kindsShown = await page.locator('[data-testid="work-card"]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute("data-kind")))]);
    expect(kindsShown).toEqual(["hackathon"]);

    const sort = page.getByRole("group", { name: "Sort projects" });
    await sort.getByRole("button", { name: /Newest/i }).focus();
    await page.keyboard.press("Space");
    await expect(page).toHaveURL(/[?&]sort=newest/);
    await expect(sort.getByRole("button", { name: /Newest/i })).toHaveAttribute("aria-pressed", "true");

    // The URL state survives a reload.
    await page.reload();
    await expect(page.locator('[data-testid="work-card"]')).toHaveCount(hack);
    expect(errors).toEqual([]);
  });

  test("gallery lightbox traps focus, steps with arrows and closes on Esc", async ({ page }) => {
    await page.goto(`/work/${withGallery.slug}/`);
    const opener = page.locator('[data-testid="gallery"] button').first();
    await opener.scrollIntoViewIfNeeded();
    await opener.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="lightbox"]')).toContainText(`1 / ${withGallery.gallery!.length}`);
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('[data-testid="lightbox"]')).toContainText(`2 / ${withGallery.gallery!.length}`);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});
