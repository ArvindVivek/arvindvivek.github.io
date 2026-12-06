import { describe, expect, it } from "vitest";
import { grow, hitTest, intersects, seeded, TEXT_MARGIN, PARALLAX, wallBreakpoint, wallLayout } from "@/lib/gl/wall-layout";

// Text rects measured from the live Lobby (getBoundingClientRect of [data-lobby-text]).
const cases = [
  { name: "desktop 1440x900", vp: { w: 1440, h: 900 }, text: { x: 58, y: 177, w: 756, h: 546 }, cols: 8, min: 30, max: 48 },
  { name: "tablet 1024x768", vp: { w: 1024, h: 768 }, text: { x: 40, y: 150, w: 700, h: 470 }, cols: 6, min: 14, max: 40 },
  { name: "mobile 390x844", vp: { w: 390, h: 844 }, text: { x: 20, y: 171, w: 350, h: 501 }, cols: 3, min: 6, max: 20 },
];

describe("wallLayout", () => {
  for (const c of cases) {
    it(`${c.name}: no tile touches the grown text rect`, () => {
      const lay = wallLayout(c.vp, c.text);
      const keepOut = grow(c.text, TEXT_MARGIN);
      expect(lay.cols).toBe(c.cols);
      for (const r of lay.rects) expect(intersects(r, keepOut)).toBe(false);
      expect(lay.rects.length).toBeGreaterThanOrEqual(c.min);
      expect(lay.rects.length).toBeLessThanOrEqual(c.max);
    });

    it(`${c.name}: tiles are 16:10, rows fill to the bottom edge, indices are dense`, () => {
      const lay = wallLayout(c.vp, c.text);
      expect(lay.tileW / lay.tileH).toBeCloseTo(1.6, 5);
      const last = Math.max(...lay.rects.map((r) => r.y + r.h));
      expect(last).toBeGreaterThanOrEqual(c.vp.h);
      lay.rects.forEach((r, i) => expect(r.index).toBe(i));
    });
  }

  it("is deterministic", () => {
    const a = wallLayout({ w: 1440, h: 900 }, cases[0].text);
    const b = wallLayout({ w: 1440, h: 900 }, cases[0].text);
    expect(b).toEqual(a);
  });

  it("odd rows shift by half a pitch and carry one extra tile", () => {
    const lay = wallLayout({ w: 1440, h: 900 }, null);
    const row0 = lay.rects.filter((r) => r.row === 0);
    const row1 = lay.rects.filter((r) => r.row === 1);
    expect(row0).toHaveLength(8);
    expect(row1).toHaveLength(9);
    expect(row1[0].x).toBeCloseTo(-(lay.tileW + lay.gap) / 2, 5);
  });

  it("parts tiles away from the text middle", () => {
    const lay = wallLayout({ w: 1440, h: 900 }, cases[0].text);
    const mid = cases[0].text.y + cases[0].text.h / 2;
    for (const r of lay.rects) expect(r.dir).toBe(r.y + r.h / 2 < mid ? -1 : 1);
  });

  it("keeps parallax inside the text margin", () => {
    expect(PARALLAX).toBeLessThan(TEXT_MARGIN);
  });

  it("breakpoints", () => {
    expect(wallBreakpoint(390).cols).toBe(3);
    expect(wallBreakpoint(768).cols).toBe(6);
    expect(wallBreakpoint(1199).cols).toBe(6);
    expect(wallBreakpoint(1200).cols).toBe(8);
  });

  it("seeded stays in 0..1 and varies", () => {
    const vals = Array.from({ length: 200 }, (_, i) => seeded(i, 7));
    for (const v of vals) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(new Set(vals.map((v) => v.toFixed(3))).size).toBeGreaterThan(150);
  });

  it("hitTest finds a tile and respects offsets", () => {
    const lay = wallLayout({ w: 1440, h: 900 }, null);
    const r = lay.rects[3];
    expect(hitTest(lay, r.x + 5, r.y + 5)).toBe(3);
    expect(hitTest(lay, r.x + r.w / 2, r.y + r.h + lay.gap / 2)).toBe(-1);
    expect(hitTest(lay, r.x + 5, r.y + 5, () => ({ dx: 0, dy: 2000 }))).toBe(-1);
  });
});
