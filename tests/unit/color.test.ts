import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { contrast, readableOn, tint, parseColor } from "@/lib/color";
import { parseCount } from "@/components/ui/Counter";

const projects = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../content/projects.json"), "utf8")) as {
  slug: string;
  kind: string;
  accent: string;
}[];

describe("color", () => {
  it("measures WCAG contrast", () => {
    expect(contrast("#000", "#fff")).toBeCloseTo(21, 5);
    expect(contrast("#fff", "#fff")).toBeCloseTo(1, 5);
    // Spec values from DESIGN.md §2.
    expect(contrast("#141311", "#F3F0E8")).toBeGreaterThan(16);
    expect(contrast("#55514A", "#F3F0E8")).toBeGreaterThan(6.8);
    expect(contrast("#8A857B", "#0B0A09")).toBeGreaterThan(5.3);
  });

  it("parses hex and rgb()", () => {
    expect(parseColor("#e8412a")).toEqual([232, 65, 42]);
    expect(parseColor("#fff")).toEqual([255, 255, 255]);
    expect(parseColor("rgb(232, 65, 42)")).toEqual([232, 65, 42]);
  });

  it("picks the more readable of black and white", () => {
    expect(readableOn("#FDE047")).toBe("#000");
    expect(readableOn("#1E3A8A")).toBe("#fff");
  });

  it("tints toward white and shades toward black", () => {
    expect(tint("#000000", 50)).toBe("#808080");
    expect(tint("#ffffff", -100)).toBe("#000000");
    expect(tint("#E8412A", 0)).toBe("#e8412a");
  });

  it("reaches 4.5:1 for every Kitchen Labs accent shown", () => {
    const studio = projects.filter((p) => p.kind === "kitchenlabs");
    expect(studio).toHaveLength(8);
    for (const p of studio) {
      expect(contrast(readableOn(p.accent), p.accent), `${p.slug} ${p.accent}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("reaches 4.5:1 for every project accent", () => {
    for (const p of projects) expect(contrast(readableOn(p.accent), p.accent), p.slug).toBeGreaterThanOrEqual(4.5);
  });
});

describe("Counter parsing", () => {
  it("keeps prefixes, suffixes, commas and decimals", () => {
    expect(parseCount("$2.5M")).toMatchObject({ prefix: "$", num: 2.5, decimals: 1, suffix: "M" });
    expect(parseCount("1,240")).toMatchObject({ num: 1240, commas: true });
    expect(parseCount("100+")).toMatchObject({ num: 100, suffix: "+" });
    expect(parseCount("Now")).toBeNull();
  });
});
