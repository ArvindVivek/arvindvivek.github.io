import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

type State = { middle: number[]; arm: number; tier: string; at: number[]; speed: number; piloting: boolean; awake: string[]; top: number; firm: boolean; clear: number; hard: boolean; water: number[] | null; ship: number[] };
type Stage = HTMLCanvasElement & { world: { state: State; place: (at: number[], yaw: number, pitch: number) => void } };
const errors: string[] = [];
const open = async (page: Page, flown = true) => {
  errors.length = 0; page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) errors.push(m.text()); }); page.on("pageerror", (e) => errors.push(e.message));
  if (flown) await page.addInitScript(() => localStorage.setItem("flown", "1")); await page.goto("/"); await expect(page.locator("canvas")).toHaveClass(/opacity-100/, { timeout: 45_000 });
};
const state = (page: Page) => page.evaluate(() => (document.querySelector("canvas") as Stage).world.state);
const place = (page: Page, at: number[], yaw = 0, pitch = 0) => page.evaluate(([a, y, p]) => (document.querySelector("canvas") as Stage).world.place(a as number[], y as number, p as number), [at, yaw, pitch] as const);
/** How much there is to see: 0 for a flat color. One bad number in a shader turns the whole screen black. */
const picture = async (page: Page) => { const v = page.viewportSize()!, shot = await page.screenshot({ clip: { x: v.width * 0.1, y: v.height * 0.2, width: v.width * 0.8, height: v.height * 0.6 } }); return (await sharp(shot).greyscale().stats()).channels[0].stdev; };

test("opens on a picture with the logo, links, name and UTC clock, and nothing scrolls", async ({ page }) => {
  await open(page); await page.waitForTimeout(6500); expect(await picture(page)).toBeGreaterThan(8);
  const to = { GitHub: "https://github.com/ArvindVivek", LinkedIn: "https://www.linkedin.com/in/arvind-vivekanandan", X: "https://x.com/arvindvivek03" };
  for (const [name, href] of Object.entries(to)) await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  await expect(page.getByRole("link", { name: "Email" })).toHaveAttribute("href", /^mailto:.+@/); await expect(page.getByText("© 2026 Arvind Vivekanandan")).toBeVisible();
  const clock = page.locator(".clock time"), shown = Date.parse((await clock.getAttribute("datetime"))!); expect(Math.abs(shown - Date.now())).toBeLessThan(2500); await expect(clock).toHaveText(/^\d{6}$/);
  expect(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0]); expect(errors).toEqual([]);
});

test("W, A, S, D and Shift fly the suit, the logo brings it back", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "phones fly by thumb"); await open(page, false); await page.waitForTimeout(500);
  await page.keyboard.down("KeyW"); await expect.poll(async () => (await state(page)).at[2], { timeout: 8000 }).toBeLessThan(-15); const a = await state(page); expect(a.speed).toBeGreaterThan(12);
  await page.keyboard.down("Shift"); await expect.poll(async () => (await state(page)).speed, { timeout: 8000 }).toBeGreaterThan(a.speed * 1.5); await page.keyboard.up("Shift"); await page.keyboard.up("KeyW");
  await page.getByRole("button", { name: "Back to the start" }).click(); await page.waitForTimeout(300); const c = await state(page); expect(Math.hypot(...c.at)).toBeLessThan(2); expect(errors).toEqual([]);
});

test("a thumb flies and another looks", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch only"); await open(page); const v = page.viewportSize()!, cdp = await page.context().newCDPSession(page), send = (type: "touchStart" | "touchMove" | "touchEnd", y: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: v.width * 0.25, y, id: 1 }] });
  await send("touchStart", v.height * 0.7); await send("touchMove", v.height * 0.7 - 50); await page.waitForTimeout(3500); const s = await state(page); await send("touchEnd", 0); expect(Math.hypot(...s.at)).toBeGreaterThan(8); expect(errors).toEqual([]);
});

test("the keyboard can fly to every place without the flight keys", async ({ page }) => {
  await open(page); await page.waitForTimeout(500); const b = page.getByRole("button", { name: "Fly to Needle" }); await b.focus(); await expect(b).toBeInViewport(); await page.keyboard.press("Enter"); await expect.poll(async () => { const { at } = await state(page); return Math.hypot(at[0] - 4, at[1], at[2] + 26); }, { timeout: 15_000 }).toBeLessThan(2); await expect(page.getByRole("button", { name: /board/ })).toBeVisible(); await expect(page.getByRole("navigation", { name: "Fly to" }).getByRole("button")).toHaveCount(6);
});

test("the keyboard flight goes into the Garden and through the Gate", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "the same code on both"); test.setTimeout(90_000); await open(page); await page.waitForTimeout(3000);
  for (const [name, id] of [["Garden", "garden"], ["Gate", "gate"]]) { const b = page.getByRole("button", { name: `Fly to ${name}` }); await b.focus(); await page.keyboard.press("Enter"); await expect.poll(async () => (await state(page)).awake, { timeout: 30_000 }).toContain(id); }
  expect(errors).toEqual([]);
});

test("he stays in the middle of the picture at any zoom", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "phones pinch"); await open(page); await page.waitForTimeout(6500); await page.mouse.move(700, 400); const middle = async () => { const m = (await state(page)).middle; return Math.hypot(m[0], m[1]); };
  for (const way of [400, -900]) { const from = (await state(page)).arm; await page.mouse.wheel(0, way); for (let i = 0; i < 6; i++) await page.mouse.wheel(0, way); await expect.poll(async () => Math.sign((await state(page)).arm - from)).toBe(Math.sign(way)); await page.waitForTimeout(600); expect(await middle()).toBeLessThan(0.02); }
  await page.keyboard.down("KeyW"); await page.keyboard.down("KeyA"); await page.waitForTimeout(800); expect(await middle()).toBeLessThan(0.02); expect(errors).toEqual([]);
});

test("the graphics can be chosen, are remembered, and keep your place", async ({ page }) => {
  await open(page); await page.waitForTimeout(1000); await place(page, [20, 2, -36]); const canvas = page.locator("canvas");
  await page.getByRole("button", { name: /^Graphics/ }).click(); await page.getByRole("button", { name: /^Performance/ }).click(); await expect(canvas).toHaveClass(/opacity-0/); await expect(canvas).toHaveClass(/opacity-100/, { timeout: 45_000 });
  const s = await state(page); expect(s.tier).toBe("low"); expect(Math.hypot(s.at[0] - 20, s.at[1] - 2, s.at[2] + 36)).toBeLessThan(3); await page.waitForTimeout(1500); expect(await picture(page)).toBeGreaterThan(5);
  await page.reload(); await expect(page.getByRole("button", { name: "Graphics: Performance" })).toBeVisible(); expect(errors).toEqual([]);
});

test("a reset graphics chip starts the scene again", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "the same code on both"); await open(page); await page.evaluate(() => (document.querySelector("canvas") as HTMLCanvasElement).getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(page.getByRole("status", { name: "Loading" })).toBeVisible(); await expect(page.locator("canvas")).toHaveClass(/opacity-100/, { timeout: 45_000 }); await page.waitForTimeout(3000); expect(await picture(page)).toBeGreaterThan(8);
});

test("you can climb into the Needle, fly it away and step out", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "phones have the same button, tested by hand"); await open(page); await page.waitForTimeout(1500); await place(page, [20, 2, -36], 0.7, -0.35);
  await page.getByRole("button", { name: /board/ }).click(); await expect.poll(async () => (await state(page)).piloting, { timeout: 8000 }).toBe(true); const from = (await state(page)).at;
  await page.keyboard.down("KeyW"); await page.waitForTimeout(3000); await page.keyboard.up("KeyW"); const to = (await state(page)).at; expect(Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])).toBeGreaterThan(40);
  await page.keyboard.press("KeyF"); await expect.poll(async () => (await state(page)).piloting).toBe(false); expect((await state(page)).hard).toBe(true); await expect(page.getByRole("button", { name: /board/ })).toBeVisible(); expect(errors).toEqual([]);
});

test("every place draws, and the ship wakes when you come near", async ({ page }) => {
  await open(page); await page.waitForLoadState("networkidle"); await page.waitForTimeout(1500);
  for (const [name, at, yaw, pitch] of [["ship", [-112, 30, -215], 0, 0], ["relay", [284, -24, -402], -0.5, -0.2], ["garden", [386, 132, -778], -1.1, -0.2], ["gate", [-905, 103, -1010], 0.85, 0.05], ["hole", [1180, 745, -1130], -1.05, 0.4]] as const) { await place(page, [...at], yaw, pitch); await page.waitForTimeout(900); expect(await picture(page), name).toBeGreaterThan(5); }
  expect((await state(page)).awake).toContain("leviathan"); expect(errors).toEqual([]);
});

test("nothing can be flown through: the hull stops him at boost, and he stands off it by his own size", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "the same code on both"); await open(page); await expect.poll(async () => (await state(page)).firm, { timeout: 40_000 }).toBe(true); await place(page, [-60, 45, -230], 0.3, -0.12); await page.keyboard.down("KeyW"); await page.keyboard.down("ShiftLeft");
  let least = 99; for (let i = 0; i < 24; i++) { await page.waitForTimeout(150); least = Math.min(least, (await state(page)).clear); } expect(least).toBeLessThan(1.3); expect(least).toBeGreaterThan(1.05); expect(errors).toEqual([]);
});

test("the Leviathan can be entered: the door opens for him and the hall leads to the reactor room", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "the same code on both"); await open(page); await expect.poll(async () => (await state(page)).firm, { timeout: 40_000 }).toBe(true);
  // From inside the hangar, straight along the ship's own axis: in through the door at 46 m, out of the hall at 60 m.
  const at = (x: number, y: number, z: number) => page.evaluate(([p, q]) => (document.querySelector("canvas") as unknown as { world: { inShip: (p: number[], to: number[]) => void } }).world.inShip(p, q), [[x, y, z], [x, y, z + 20]]);
  await at(-12, 9.5, 36); await page.waitForTimeout(2200); await page.keyboard.down("KeyW"); await expect.poll(async () => (await state(page)).ship[2], { timeout: 15_000 }).toBeGreaterThan(61); await page.keyboard.up("KeyW");
  // On through the second door and the crew's passage to the bridge.
  await at(0, 9.5, 88); await page.waitForTimeout(2200); await page.keyboard.down("KeyW"); await expect.poll(async () => (await state(page)).ship[2], { timeout: 15_000 }).toBeGreaterThan(121); await page.keyboard.up("KeyW"); expect(errors).toEqual([]);
});

test("the pool is real water: still until he drops in, then it moves, then it settles", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "the same code on both"); await open(page); await expect.poll(async () => (await state(page)).firm, { timeout: 40_000 }).toBe(true); const high = async () => { const w = (await state(page)).water!; return w[1] - w[0]; };
  await place(page, [429, 124.5, -800], -1.13, 0); await page.waitForTimeout(300); expect(await high()).toBeLessThan(0.05); await page.keyboard.down("KeyC"); await page.waitForTimeout(1500); await page.keyboard.up("KeyC"); const moved = await high(); expect(moved).toBeGreaterThan(0.08);
  await place(page, [386, 132, -778], -1.1, -0.2); await page.waitForTimeout(6000); expect(await high()).toBeLessThan(moved * 0.6); expect(errors).toEqual([]);
});

test("without 3D there is still a picture and every link", async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto("/"); await expect(page.getByAltText("An astronaut drifting in space")).toBeVisible(); await expect(page.getByRole("link")).toHaveCount(4);
});

test("an unknown page leads home", async ({ page }) => { await page.goto("/404.html"); await expect(page.getByRole("link", { name: "Drift back" })).toHaveAttribute("href", "/"); });

test("sound starts with the first key, and the switch beside Graphics is remembered", async ({ page, isMobile }) => {
  const heard = () => page.evaluate(() => (document.querySelector("canvas") as unknown as { sound: { state: { on: boolean; running: boolean; playing: string[]; played: string[] } } }).sound.state);
  await open(page); const b = page.getByRole("button", { name: "Sound", exact: true }); await expect(b).toHaveAttribute("aria-pressed", "true"); expect((await heard()).running).toBe(false);
  if (isMobile) await page.getByRole("button", { name: "Back to the start" }).tap(); else await page.keyboard.press("KeyC"); await expect.poll(async () => (await heard()).running, { timeout: 10_000 }).toBe(true); await expect.poll(async () => (await heard()).playing, { timeout: 20_000 }).toContain("air");
  if (!isMobile) { await page.keyboard.down("KeyW"); await expect.poll(async () => (await heard()).playing, { timeout: 10_000 }).toContain("jet"); await page.keyboard.up("KeyW"); await expect.poll(async () => (await heard()).playing, { timeout: 10_000 }).not.toContain("jet"); }
  await b.click(); await expect(b).toHaveAttribute("aria-pressed", "false"); await expect.poll(async () => (await heard()).running, { timeout: 5000 }).toBe(false);
  await page.reload(); await expect(b).toHaveAttribute("aria-pressed", "false", { timeout: 30_000 }); await b.click(); await expect(b).toHaveAttribute("aria-pressed", "true"); await expect.poll(async () => (await heard()).running, { timeout: 5000 }).toBe(true); expect(errors).toEqual([]);
});

test("a click hides the cursor, and the page says that Esc brings it back", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has no cursor"); await open(page); const line = page.getByText("to show the cursor"); await expect(line).toHaveCount(0);
  await page.mouse.click(640, 300); await expect(line).toBeVisible(); await page.screenshot({ path: "test-results/esc.png" });
  // The browser itself handles Esc, out of a test's reach: let go the way it does.
  await page.evaluate(() => document.exitPointerLock()); await expect(line).toHaveCount(0);
});
